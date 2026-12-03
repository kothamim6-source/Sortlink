import React, { useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Gift,
  KeyRound,
  Link2,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Share2,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { api, copyToClipboard } from '../api';
import { useLanguage } from '../i18n';
import type {
  AppSettings,
  LinkAnalyticsSummary,
  ReferralMember,
  UserLink,
  UserProfile,
} from '../types';
import { AVATAR_OPTIONS, GamingAvatar } from './GamingAvatar';

interface ProfileViewProps {
  user: UserProfile;
  links: UserLink[];
  analytics?: LinkAnalyticsSummary | null;
  settings: AppSettings;
  onLinksChanged: (links: UserLink[]) => void;
  onUserUpdated: (user: UserProfile) => void;
  onOpenSubscribe: () => void;
  onNavigateWallet: () => void;
  onNotify?: (type: 'success' | 'warning' | 'error', text: string) => void;
}

const DURATION_OPTIONS = [10, 15, 20, 30, 45, 60];

function getCountdownParts(expiresAt: number, now: number) {
  const diff = Math.max(0, expiresAt - now);
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const min = Math.floor((totalSec % 3600) / 60);
  const sec = totalSec % 60;
  return { days, hours, min, sec, active: diff > 0 };
}

const BADGE_HI_MAP: Record<string, { title: string; desc: string }> = {
  first_ad: { title: 'पहला कदम', desc: 'अपना पहला विज्ञापन सफलतापूर्वक देखें' },
  ads_25: { title: 'एड एक्सप्लोरर', desc: 'कुल 25 विज्ञापन देखें' },
  ads_100: { title: 'एड मास्टर', desc: 'कुल 100 विज्ञापन देखें' },
  ads_500: { title: 'गोल्डन लीजेंड', desc: 'कुल 500 विज्ञापन देखें' },
  streak_7: { title: '7 दिन की स्ट्रीक', desc: 'लगातार 7 दिन डेली चेक-इन करें' },
  ref_5: { title: 'टीम लीडर', desc: 'कम से कम 5 दोस्तों को रेफर करें' },
};

export function ProfileView({
  user,
  links,
  analytics,
  settings,
  onLinksChanged,
  onUserUpdated,
  onOpenSubscribe,
  onNavigateWallet,
  onNotify,
}: ProfileViewProps) {
  const { t, lang, L } = useLanguage();
  const [now, setNow] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [editName, setEditName] = useState(user.name);
  const [editAvatar, setEditAvatar] = useState(user.avatar_id || 'cyber_miner');
  const [savingProfile, setSavingProfile] = useState(false);
  const [editingPassword, setEditingPassword] = useState(false);
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmNewPass, setConfirmNewPass] = useState('');
  const [savingPass, setSavingPass] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [durationSeconds, setDurationSeconds] = useState(15);
  const [submitting, setSubmitting] = useState(false);
  const [boostingId, setBoostingId] = useState<number | null>(null);
  const [claimingBadgeId, setClaimingBadgeId] = useState<string | null>(null);
  const [newlyAddedId, setNewlyAddedId] = useState<number | null>(null);
  const [linkNotice, setLinkNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [referrals, setReferrals] = useState<ReferralMember[]>([]);
  const [refCount, setRefCount] = useState(user.referral_count ?? 0);
  const [refCoinsEarned, setRefCoinsEarned] = useState(user.referral_coins_earned ?? 0);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    void api
      .getReferrals()
      .then((res) => {
        if (!active) return;
        setReferrals(res.referrals);
        setRefCount(res.referralCount);
        setRefCoinsEarned(res.referralCoinsEarned);
      })
      .catch(() => {
        // Keep user summary numbers
      });
    return () => {
      active = false;
    };
  }, [user.id]);

  const countdown = getCountdownParts(user.auto_play_expires_at, now);
  const getDurationPricing = (sec: number) => {
    const fallbackCost = Number.parseInt(settings.owner_view_cost_coins, 10) || 5;
    const map: Record<number, { reward: string; cost: string }> = {
      10: { reward: settings.reward_10s_coins, cost: settings.cost_10s_coins },
      15: { reward: settings.reward_15s_coins, cost: settings.cost_15s_coins },
      20: { reward: settings.reward_20s_coins, cost: settings.cost_20s_coins },
      30: { reward: settings.reward_30s_coins, cost: settings.cost_30s_coins },
      45: { reward: settings.reward_45s_coins, cost: settings.cost_45s_coins },
      60: { reward: settings.reward_60s_coins, cost: settings.cost_60s_coins },
    };
    const item = map[sec];
    return {
      reward: Number.parseInt(item?.reward || '', 10) || sec,
      cost: Number.parseInt(item?.cost || '', 10) || fallbackCost,
    };
  };
  const selectedPricing = getDurationPricing(durationSeconds);
  const minOwnerCost = Math.min(...DURATION_OPTIONS.map((sec) => getDurationPricing(sec).cost));
  const referralSignupBonus = Number.parseInt(settings.referral_signup_bonus_coins, 10) || 25;
  const referralCommissionPct = Number.parseInt(settings.referral_commission_percent, 10) || 10;
  const boostCostCoins = Number.parseInt(settings.boost_cost_coins, 10) || 50;
  const boostDurationHours = Number.parseInt(settings.boost_duration_hours, 10) || 6;
  const bronzeFeePct = Number.parseFloat(settings.vip_bronze_fee_pct) || 5;
  const silverBonusPct = Number.parseFloat(settings.vip_silver_bonus_pct) || 10;
  const silverFeePct = Number.parseFloat(settings.vip_silver_fee_pct) || 2;
  const goldBonusPct = Number.parseFloat(settings.vip_gold_bonus_pct) || 20;
  const goldFeePct = Number.parseFloat(settings.vip_gold_fee_pct) || 0;
  const vip = user.vip ?? {
    tier: 'bronze' as const,
    label: 'Bronze',
    bonusPercent: 0,
    withdrawFeePercent: bronzeFeePct,
    nextTierLabel: 'Silver',
    nextTargetAds: Number.parseInt(settings.vip_silver_ads, 10) || 50,
    nextTargetRefs: Number.parseInt(settings.vip_silver_refs, 10) || 3,
  };
  const basePath =
    typeof window !== 'undefined'
      ? window.location.pathname.replace(/\/index\.html$/i, '').replace(/\/+$/, '')
      : '';
  const referralLink =
    typeof window !== 'undefined'
      ? `${window.location.origin}${basePath}/?ref=${user.uid}`
      : `/?ref=${user.uid}`;

  const handleCopyRefLink = async () => {
    const ok = await copyToClipboard(referralLink);
    if (ok) {
      setCopiedRef(true);
      onNotify?.('success', t('prof_ref_copied_banner'));
      window.setTimeout(() => setCopiedRef(false), 3000);
    } else {
      onNotify?.('warning', referralLink);
    }
  };

  const handleShareRefLink = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: '19-20 Ad mining',
          text: t('prof_ref_desc', {
            bonus: referralSignupBonus,
            pct: referralCommissionPct,
          }),
          url: referralLink,
        });
        return;
      } catch {
        // user cancelled or share unavailable — fallback to copy
      }
    }
    await handleCopyRefLink();
  };

  const handleCopyUid = async () => {
    const ok = await copyToClipboard(user.uid);
    if (ok) {
      setCopied(true);
      onNotify?.('success', t('prof_uid_copied_banner', { uid: user.uid }));
      window.setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleAddLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLinkNotice(null);
    const trimmedUrl = url.trim();
    const normalizedUrl =
      trimmedUrl && !/^https?:\/\//i.test(trimmedUrl) ? `https://${trimmedUrl}` : trimmedUrl;

    setSubmitting(true);
    try {
      const res = await api.addMyLink({
        url: normalizedUrl,
        title: title.trim(),
        durationSeconds,
      });
      onLinksChanged([res.link, ...links]);
      setUrl('');
      setTitle('');
      setDurationSeconds(15);
      setShowAddForm(false);
      setNewlyAddedId(res.link.id);
      const msg = t('prof_link_added_banner', { title: res.link.title });
      setLinkNotice(msg);
      onNotify?.('success', msg);
      window.setTimeout(() => setNewlyAddedId((prev) => (prev === res.link.id ? null : prev)), 6000);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : L('লিংক যোগ করা যায়নি।', 'Failed to add link.', 'लिंक जोड़ा नहीं जा सका।');
      setError(msg);
      onNotify?.('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (link: UserLink) => {
    setError(null);
    const nextStatus = link.status === 'active' ? 'paused' : 'active';
    try {
      const res = await api.updateMyLink(link.id, { status: nextStatus });
      onLinksChanged(links.map((l) => (l.id === link.id ? res.link : l)));
      const msg =
        nextStatus === 'paused'
          ? t('prof_link_paused_banner', { title: link.title })
          : t('prof_link_resumed_banner', { title: link.title });
      setLinkNotice(msg);
      onNotify?.('success', msg);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : L('স্ট্যাটাস পরিবর্তন করা যায়নি।', 'Failed to update status.', 'स्थिति बदली नहीं जा सकी।')
      );
    }
  };

  const handleDeleteLink = async (link: UserLink) => {
    setError(null);
    try {
      await api.deleteMyLink(link.id);
      onLinksChanged(links.filter((l) => l.id !== link.id));
      const msg = t('prof_link_deleted_banner', { title: link.title });
      setLinkNotice(msg);
      onNotify?.('success', msg);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : L('লিংক ডিলিট করা যায়নি।', 'Failed to delete link.', 'लिंक हटाया नहीं जा सका।')
      );
    }
  };

  const handleBoostLink = async (link: UserLink) => {
    setError(null);
    setLinkNotice(null);
    setBoostingId(link.id);
    try {
      const res = await api.boostMyLink(link.id);
      onLinksChanged(links.map((l) => (l.id === link.id ? res.link : l)));
      onUserUpdated(res.user);
      const msg = L(
        `"${link.title}" এডটি ${boostDurationHours} ঘন্টার জন্য হোম পেইজের টপে Boost করা হয়েছে!`,
        `"${link.title}" is now boosted at the top of the feed for ${boostDurationHours}h!`,
        `"${link.title}" को ${boostDurationHours} घंटे के लिए होम फ़ीड के शीर्ष पर Boost किया गया!`
      );
      setLinkNotice(msg);
      onNotify?.('success', msg);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : L('এড বুস্ট করা যায়নি।', 'Failed to boost link.', 'लिंक Boost नहीं हो सका।');
      setError(msg);
      onNotify?.('error', msg);
    } finally {
      setBoostingId(null);
    }
  };

  const handleClaimBadge = async (badgeId: string) => {
    setError(null);
    setClaimingBadgeId(badgeId);
    try {
      const res = await api.claimBadge(badgeId);
      onUserUpdated(res.user);
      onNotify?.(
        'success',
        L(
          `ব্যাজ বোনাস +${res.coinsAwarded} কয়েন যোগ হয়েছে!`,
          `Badge bonus +${res.coinsAwarded} coins added!`,
          `बैज बोनस +${res.coinsAwarded} कॉइन्स जोड़े गए!`
        )
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : L('ব্যাজ ক্লেইম করা যায়নি।', 'Failed to claim badge.', 'बैज क्लेम नहीं हो सका।');
      setError(msg);
      onNotify?.('error', msg);
    } finally {
      setClaimingBadgeId(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavingProfile(true);
    try {
      const res = await api.updateProfile({
        name: editName.trim(),
        avatarId: editAvatar,
      });
      onUserUpdated(res.user);
      setEditingProfile(false);
      onNotify?.(
        'success',
        L(
          'প্রোফাইল নাম ও অবতার সফলভাবে আপডেট হয়েছে!',
          'Profile name & avatar updated successfully!',
          'प्रोफ़ाइल नाम और अवतार सफलतापूर्वक अपडेट हो गए!'
        )
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : L('প্রোফাইল আপডেট করা যায়নি।', 'Failed to update profile.', 'प्रोफ़ाइल अपडेट नहीं हो सकी।');
      setError(msg);
      onNotify?.('error', msg);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPass !== confirmNewPass) {
      const msg = L(
        'নতুন পাসওয়ার্ড ও কনফার্ম পাসওয়ার্ড মেলেনি।',
        'New password and confirm password do not match.',
        'नया पासवर्ड और कन्फर्म पासवर्ड मेल नहीं खाते।'
      );
      setError(msg);
      onNotify?.('error', msg);
      return;
    }
    setSavingPass(true);
    try {
      await api.changePassword({ currentPassword: currentPass, newPassword: newPass });
      setCurrentPass('');
      setNewPass('');
      setConfirmNewPass('');
      setEditingPassword(false);
      onNotify?.(
        'success',
        L(
          'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে!',
          'Password changed successfully!',
          'पासवर्ड सफलतापूर्वक बदल गया!'
        )
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : L(
              'পাসওয়ার্ড পরিবর্তন করা যায়নি।',
              'Failed to change password.',
              'पासवर्ड बदला नहीं जा सका।'
            );
      setError(msg);
      onNotify?.('error', msg);
    } finally {
      setSavingPass(false);
    }
  };

  return (
    <div className="space-y-4 pb-24 lg:pb-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 space-y-4">
          {/* Your UID + Avatar & Profile Customization Card */}
          <div className="game-panel p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <GamingAvatar
                  avatarId={user.avatar_id}
                  vipTier={vip.tier}
                  size="lg"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#CBD5E1]">{t('prof_your_uid')}</p>
                  <p className="text-2xl font-extrabold tracking-wide text-[#FBBF24] font-mono-num leading-tight">
                    {user.uid}
                  </p>
                  <p className="text-xs font-medium text-[#CBD5E1] truncate max-w-[210px]">
                    {user.name} · {user.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyUid()}
                aria-label={t('btn_copy')}
                className={`game-btn min-h-[42px] px-3.5 text-xs shrink-0 ${
                  copied ? 'game-btn-gold' : 'game-btn-green'
                }`}
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? t('btn_copied') : t('btn_copy')}</span>
              </button>
            </div>

            {copied && (
              <div className="rounded-xl bg-[#0F4A28] border-2 border-[#22C55E] px-3 py-2 text-xs font-bold text-white flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#6EE7B7] shrink-0" />
                <span>{t('prof_uid_copied_banner', { uid: user.uid })}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setEditName(user.name);
                  setEditAvatar(user.avatar_id || 'cyber_miner');
                  setEditingPassword(false);
                  setEditingProfile((prev) => !prev);
                }}
                className={`game-btn h-9 px-3 text-xs ${
                  editingProfile ? 'game-btn-gold' : 'game-btn-slate'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{L('অবতার ও নাম', 'Avatar & Name', 'अवतार व नाम')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingProfile(false);
                  setEditingPassword((prev) => !prev);
                }}
                className={`game-btn h-9 px-3 text-xs ${
                  editingPassword ? 'game-btn-gold' : 'game-btn-slate'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{L('পাসওয়ার্ড পরিবর্তন', 'Change Password', 'पासवर्ड बदलें')}</span>
              </button>
            </div>

            {editingProfile && (
              <form
                onSubmit={handleSaveProfile}
                className="game-subpanel p-3.5 space-y-3 border border-[#38BDF8]/40"
              >
                <div>
                  <label className="block text-xs font-bold text-[#E2E8F0] mb-1">
                    {L('আপনার প্রদর্শিত নাম', 'Display Name', 'आपका प्रदर्शित नाम')}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="game-input w-full h-10 px-3 text-xs sm:text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#E2E8F0] mb-1.5">
                    {L('গেমিং অবতার বেছে নিন', 'Choose Gaming Avatar', 'गेमिंग अवतार चुनें')}
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {AVATAR_OPTIONS.map((opt) => {
                      const selected = editAvatar === opt.id;
                      const shortLabel =
                        lang === 'en'
                          ? opt.labelEn.split(' ')[0]
                          : lang === 'hi'
                          ? opt.labelHi.split(' ')[0]
                          : opt.labelBn.split(' ')[0];
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setEditAvatar(opt.id)}
                          className={`rounded-xl p-1.5 border-2 flex flex-col items-center gap-1 transition-all cursor-pointer ${
                            selected
                              ? 'border-[#FBBF24] bg-[#2B220B]'
                              : 'border-[#293B60] bg-[#0D1526] hover:border-[#3B5284]'
                          }`}
                        >
                          <GamingAvatar avatarId={opt.id} size="sm" />
                          <span className="text-[10px] font-bold text-[#E2E8F0] truncate w-full text-center">
                            {shortLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingProfile(false)}
                    className="game-btn game-btn-slate h-9 px-3 text-xs"
                  >
                    {t('btn_cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="game-btn game-btn-green h-9 px-4 text-xs"
                  >
                    {savingProfile
                      ? L('সেভ হচ্ছে...', 'Saving...', 'सेव हो रहा है...')
                      : L('প্রোফাইল সেভ করুন', 'Save Profile', 'प्रोफ़ाइल सेव करें')}
                  </button>
                </div>
              </form>
            )}

            {editingPassword && (
              <form
                onSubmit={handleSavePassword}
                className="game-subpanel p-3.5 space-y-2.5 border border-[#F59E0B]/40 text-xs"
              >
                <div>
                  <label className="block font-bold text-[#E2E8F0] mb-1">
                    {L('বর্তমান পাসওয়ার্ড', 'Current Password', 'वर्तमान पासवर्ड')}
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPass}
                    onChange={(e) => setCurrentPass(e.target.value)}
                    placeholder={L(
                      'বর্তমান পাসওয়ার্ড লিখুন',
                      'Enter current password',
                      'वर्तमान पासवर्ड दर्ज करें'
                    )}
                    className="game-input w-full h-10 px-3"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#E2E8F0] mb-1">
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
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    placeholder={L(
                      'নতুন পাসওয়ার্ড দিন',
                      'Enter new password',
                      'नया पासवर्ड दर्ज करें'
                    )}
                    className="game-input w-full h-10 px-3"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#E2E8F0] mb-1">
                    {L(
                      'নতুন পাসওয়ার্ড নিশ্চিত করুন',
                      'Confirm New Password',
                      'नए पासवर्ड की पुष्टि करें'
                    )}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmNewPass}
                    onChange={(e) => setConfirmNewPass(e.target.value)}
                    placeholder={L('আবার লিখুন', 'Re-enter new password', 'दोबारा दर्ज करें')}
                    className="game-input w-full h-10 px-3"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingPassword(false)}
                    className="game-btn game-btn-slate h-9 px-3 text-xs"
                  >
                    {t('btn_cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={savingPass}
                    className="game-btn game-btn-gold h-9 px-4 text-xs"
                  >
                    {savingPass
                      ? L('আপডেট হচ্ছে...', 'Updating...', 'अपडेट हो रहा है...')
                      : L('পাসওয়ার্ড আপডেট', 'Update Password', 'पासवर्ड अपडेट करें')}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Auto-play time left Card */}
          <div className="game-panel p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-extrabold text-white">{t('prof_autoplay_left')}</p>
              <button
                type="button"
                onClick={onOpenSubscribe}
                className="game-btn game-btn-gold h-8 px-3 text-xs"
              >
                {countdown.active ? t('prof_extend_time') : t('prof_get_sub')}
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[
                { label: t('prof_days'), value: countdown.days },
                { label: t('prof_hours'), value: countdown.hours },
                { label: t('prof_min'), value: countdown.min },
                { label: t('prof_sec'), value: countdown.sec },
              ].map((unit) => (
                <div key={unit.label} className="game-subpanel py-3 px-2 text-center">
                  <p className="text-xl font-extrabold text-[#4ADE80] font-mono-num">
                    {String(unit.value).padStart(2, '0')}
                  </p>
                  <p className="text-xs font-semibold text-[#CBD5E1] mt-0.5">{unit.label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Stats Row */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="game-panel p-3.5">
              <p className="text-xs font-bold text-[#CBD5E1]">{t('prof_total_viewed')}</p>
              <p className="mt-1.5 text-2xl font-extrabold text-[#FBBF24] font-mono-num">
                {user.total_ads_viewed}
              </p>
            </div>
            <div className="game-panel p-3.5">
              <p className="text-xs font-bold text-[#CBD5E1]">{t('prof_views_received')}</p>
              <p className="mt-1.5 text-2xl font-extrabold text-white font-mono-num">
                {user.total_views_received}
              </p>
            </div>
            <div className="game-panel p-3.5">
              <p className="text-xs font-bold text-[#CBD5E1]">{t('prof_avail_coins')}</p>
              <p className="mt-1.5 text-2xl font-extrabold text-[#4ADE80] font-mono-num">
                {user.coins}
              </p>
            </div>
          </div>

          {/* VIP Level System Card */}
          <div className="game-panel p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-10 h-10 rounded-xl border-2 flex items-center justify-center shrink-0 ${
                    vip.tier === 'gold'
                      ? 'bg-[#3D2B07] border-[#F59E0B] text-[#FBBF24]'
                      : vip.tier === 'silver'
                      ? 'bg-[#1E293B] border-[#94A3B8] text-[#E2E8F0]'
                      : 'bg-[#2C1A10] border-[#B45309] text-[#F59E0B]'
                  }`}
                >
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#CBD5E1]">{t('prof_vip_label')}</p>
                  <p className="text-sm font-extrabold text-white">{vip.label} Tier</p>
                </div>
              </div>
              <div className="text-right font-mono-num text-xs">
                <p className="font-extrabold text-[#4ADE80]">
                  {t('prof_vip_bonus_ad', { pct: vip.bonusPercent })}
                </p>
                <p className="text-xs font-semibold text-[#CBD5E1]">
                  {t('prof_vip_withdraw_fee', { pct: vip.withdrawFeePercent })}
                </p>
              </div>
            </div>

            {vip.nextTierLabel ? (
              <div className="game-subpanel p-3 space-y-2.5 text-xs">
                <p className="font-bold text-white">
                  {t('prof_vip_unlock_next', { tier: vip.nextTierLabel })}
                </p>
                <div>
                  <div className="flex justify-between text-[#CBD5E1] font-bold font-mono-num mb-1">
                    <span>{t('prof_vip_ads_metric')}</span>
                    <span className="text-[#4ADE80]">
                      {Math.min(user.total_ads_viewed, vip.nextTargetAds)} / {vip.nextTargetAds}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#090F1D] border border-[#2B3E66] overflow-hidden">
                    <div
                      className="h-full bg-[#22C55E]"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            (user.total_ads_viewed / Math.max(1, vip.nextTargetAds)) * 100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[#CBD5E1] font-bold font-mono-num mb-1">
                    <span>{t('prof_vip_refs_metric')}</span>
                    <span className="text-[#FBBF24]">
                      {t('prof_vip_refs_person', {
                        done: Math.min(refCount, vip.nextTargetRefs),
                        target: vip.nextTargetRefs,
                      })}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#090F1D] border border-[#2B3E66] overflow-hidden">
                    <div
                      className="h-full bg-[#F59E0B]"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round((refCount / Math.max(1, vip.nextTargetRefs)) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-[#3D2B07] border-2 border-[#F59E0B] px-3 py-2 text-xs font-bold text-[#FEF3C7]">
                {t('prof_vip_gold_max')}
              </div>
            )}

            <div className="grid grid-cols-3 gap-2 text-center text-xs font-mono-num">
              <div
                className={`rounded-xl p-2 border-2 ${
                  vip.tier === 'bronze'
                    ? 'border-[#D97706] bg-[#2C1A10]'
                    : 'border-[#293B60] bg-[#111A2E]'
                }`}
              >
                <p className="font-extrabold text-[#F59E0B]">Bronze</p>
                <p className="text-[#CBD5E1] font-semibold">+0% · {bronzeFeePct}%</p>
              </div>
              <div
                className={`rounded-xl p-2 border-2 ${
                  vip.tier === 'silver'
                    ? 'border-[#94A3B8] bg-[#1E293B]'
                    : 'border-[#293B60] bg-[#111A2E]'
                }`}
              >
                <p className="font-extrabold text-[#E2E8F0]">Silver</p>
                <p className="text-[#CBD5E1] font-semibold">
                  +{silverBonusPct}% · {silverFeePct}%
                </p>
              </div>
              <div
                className={`rounded-xl p-2 border-2 ${
                  vip.tier === 'gold'
                    ? 'border-[#FBBF24] bg-[#3D2B07]'
                    : 'border-[#293B60] bg-[#111A2E]'
                }`}
              >
                <p className="font-extrabold text-[#FBBF24]">Gold</p>
                <p className="text-[#CBD5E1] font-semibold">
                  +{goldBonusPct}% · {goldFeePct}%
                </p>
              </div>
            </div>
          </div>

          {/* Miner Level & Achievement Badges Card */}
          <div className="game-panel p-4 space-y-3.5">
            {user.miner_level && (
              <div className="game-subpanel p-3.5 space-y-2 border border-[#38BDF8]/35">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl border-2 border-[#38BDF8]/60 bg-[#0C2B48] text-[#38BDF8] flex items-center justify-center font-mono-num font-extrabold text-sm shrink-0">
                      Lv.{user.miner_level.level}
                    </div>
                    <div>
                      <p className="text-[11px] font-bold text-[#94A3B8]">
                        {L('মাইনার র‍্যাংক (XP)', 'Miner Rank (XP)', 'माइनर रैंक (XP)')}
                      </p>
                      <p className="text-sm font-extrabold text-white">{user.miner_level.title}</p>
                    </div>
                  </div>
                  <div className="text-right font-mono-num">
                    <p className="text-xs font-extrabold text-[#38BDF8]">
                      {user.miner_level.xp} XP
                    </p>
                    <p className="text-[11px] text-[#94A3B8]">
                      {L('পরবর্তী:', 'Next:', 'अगला:')} {user.miner_level.nextLevelXp} XP
                    </p>
                  </div>
                </div>
                <div className="h-2.5 rounded-full bg-[#090F1D] border border-[#2B3E66] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#38BDF8] to-[#22C55E] transition-all duration-500"
                    style={{ width: `${user.miner_level.progressPct}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-[#FBBF24]" />
                {L('অ্যাচিভমেন্ট ব্যাজ ও রিওয়ার্ড', 'Achievement Badges & Rewards', 'उपलब्धि बैज व रिवॉर्ड')}
              </h3>
              <span className="text-[11px] font-bold text-[#94A3B8] font-mono-num">
                {(user.achievements ?? []).filter((a) => a.claimed).length}/
                {(user.achievements ?? []).length}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(user.achievements ?? []).map((badge) => {
                const pct = Math.min(100, Math.round((badge.progress / Math.max(1, badge.target)) * 100));
                const hiBadge = BADGE_HI_MAP[badge.id];
                const badgeTitle =
                  lang === 'en' ? badge.titleEn : lang === 'hi' && hiBadge ? hiBadge.title : badge.titleBn;
                const badgeDesc =
                  lang === 'en' ? badge.descEn : lang === 'hi' && hiBadge ? hiBadge.desc : badge.descBn;
                return (
                  <div
                    key={badge.id}
                    className={`rounded-xl border-2 p-3 flex flex-col justify-between gap-2 text-xs ${
                      badge.claimed
                        ? 'border-[#22C55E]/50 bg-[#0F2F23]'
                        : badge.unlocked
                        ? 'border-[#F59E0B] bg-[#242017]'
                        : 'border-[#293B60] bg-[#111A2E]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-white flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
                          {badgeTitle}
                        </span>
                        <span className="font-mono-num font-extrabold text-[#4ADE80]">
                          +{badge.rewardCoins}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#CBD5E1] mt-1">{badgeDesc}</p>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] font-mono-num text-[#94A3B8]">
                        <span>{L('অগ্রগতি', 'Progress', 'प्रगति')}</span>
                        <span>
                          {badge.progress}/{badge.target}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#090F1D] overflow-hidden">
                        <div
                          className="h-full bg-[#FBBF24]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      {badge.claimed ? (
                        <div className="pt-1 flex items-center gap-1 text-[11px] font-bold text-[#6EE7B7]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {L('সংগৃহীত', 'Claimed', 'प्राप्त हुआ')}
                        </div>
                      ) : badge.unlocked ? (
                        <button
                          type="button"
                          disabled={claimingBadgeId === badge.id}
                          onClick={() => void handleClaimBadge(badge.id)}
                          className="game-btn game-btn-green w-full h-8 text-xs mt-1"
                        >
                          {claimingBadgeId === badge.id
                            ? '...'
                            : `${L('ক্লেইম', 'Claim', 'क्लेम')} +${badge.rewardCoins}`}
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Referral & Team Bonus Card */}
          <div className="game-panel p-4 space-y-3">
            <div>
              <h3 className="text-base font-extrabold text-white flex items-center gap-1.5">
                <Gift className="w-4 h-4 text-[#FBBF24]" />
                {t('prof_ref_title')}
              </h3>
              <p className="text-xs font-medium text-[#CBD5E1] mt-1 leading-relaxed">
                {t('prof_ref_desc', {
                  bonus: referralSignupBonus,
                  pct: referralCommissionPct,
                })}
              </p>
            </div>

            <div className="space-y-2.5">
              <input
                type="text"
                readOnly
                value={referralLink}
                onClick={(e) => (e.currentTarget as HTMLInputElement).select()}
                aria-label={t('prof_ref_copy_link')}
                className="game-input w-full h-11 px-3.5 text-xs sm:text-sm font-mono-num select-all"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleCopyRefLink()}
                  className={`game-btn h-11 px-3.5 text-xs sm:text-sm ${
                    copiedRef ? 'game-btn-gold' : 'game-btn-green'
                  }`}
                >
                  {copiedRef ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedRef ? t('btn_copied') : t('prof_ref_copy_link')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareRefLink()}
                  className="game-btn game-btn-blue h-11 px-3.5 text-xs sm:text-sm"
                >
                  <Share2 className="w-4 h-4" />
                  <span>{t('prof_ref_share_btn')}</span>
                </button>
              </div>
            </div>

            {copiedRef && (
              <div className="rounded-xl bg-[#0F4A28] border-2 border-[#22C55E] px-3.5 py-2.5 text-xs font-bold text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#6EE7B7] shrink-0" />
                <span>{t('prof_ref_copied_banner')}</span>
              </div>
            )}

            <div className="rounded-xl bg-[#2A1D09] border border-[#D97706] px-3 py-2.5 text-xs font-semibold text-[#FEF3C7] flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" />
              <span>{t('prof_ref_antifraud')}</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="game-subpanel p-3">
                <p className="font-bold text-[#CBD5E1]">{t('prof_ref_total')}</p>
                <p className="mt-0.5 text-lg font-extrabold text-white font-mono-num">
                  {t('prof_ref_total_count', { count: refCount })}
                </p>
              </div>
              <div className="game-subpanel p-3">
                <p className="font-bold text-[#CBD5E1]">{t('prof_ref_earned')}</p>
                <p className="mt-0.5 text-lg font-extrabold text-[#4ADE80] font-mono-num">
                  +{refCoinsEarned} {t('coins_unit')}
                </p>
              </div>
            </div>

            {referrals.length > 0 && (
              <div className="pt-2 border-t border-[#293B60] space-y-1.5">
                <p className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#4ADE80]" />
                  {t('prof_ref_team', { count: referrals.length })}
                </p>
                <div className="max-h-40 overflow-y-auto divide-y divide-[#253659]">
                  {referrals.map((member) => (
                    <div
                      key={member.uid}
                      className="py-2 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-bold text-white">{member.name}</span>{' '}
                        <span className="text-xs text-[#94A3B8] font-mono-num">
                          ({member.uid})
                        </span>
                      </div>
                      <span className="text-xs font-bold text-[#4ADE80] font-mono-num">
                        {t('prof_ref_ads_done', { count: member.total_ads_viewed })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: 7-Day Link ROI Analytics & Your Links 0/10 Manager */}
        <div className="lg:col-span-7 space-y-4">
          {(analytics || links.length > 0) && (() => {
            const summary: LinkAnalyticsSummary = analytics ?? {
              totalViewsAllTime: links.reduce((s, l) => s + l.views_count, 0),
              viewsLast7Days: 0,
              totalCoinsSpent: 0,
              avgCostPerView: 0,
              topLinkTitle: links[0]?.title ?? null,
              topLinkViews: links[0]?.views_count ?? 0,
              dailySeries: [],
            };
            const maxDayViews = Math.max(
              1,
              ...summary.dailySeries.map((d) => d.views)
            );
            return (
              <div className="game-panel p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#38BDF8]" />
                    <h2 className="text-sm sm:text-base font-extrabold text-white">
                      {L(
                        'লিংক অ্যানালিটিক্স ও ROI (গত ৭ দিন)',
                        'Link Analytics & ROI (Last 7 Days)',
                        'लिंक एनालिटिक्स और ROI (पिछले 7 दिन)'
                      )}
                    </h2>
                  </div>
                  {summary.topLinkTitle && (
                    <span className="text-xs font-bold text-[#FBBF24] truncate max-w-[230px]">
                      {L('সেরা লিংক:', 'Top Link:', 'शीर्ष लिंक:')} {summary.topLinkTitle} ({summary.topLinkViews} {t('views_word')})
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="game-subpanel p-3">
                    <p className="text-[11px] font-bold text-[#94A3B8]">
                      {L('মোট ভিউ', 'Total Views', 'कुल व्यूज')}
                    </p>
                    <p className="mt-1 text-lg font-extrabold text-white font-mono-num">
                      {summary.totalViewsAllTime}
                    </p>
                  </div>
                  <div className="game-subpanel p-3">
                    <p className="text-[11px] font-bold text-[#94A3B8]">
                      {L('গত ৭ দিন', 'Last 7 Days', 'पिछले 7 दिन')}
                    </p>
                    <p className="mt-1 text-lg font-extrabold text-[#4ADE80] font-mono-num">
                      {summary.viewsLast7Days}
                    </p>
                  </div>
                  <div className="game-subpanel p-3">
                    <p className="text-[11px] font-bold text-[#94A3B8]">
                      {L('মোট খরচ', 'Total Spent', 'कुल खर्च')}
                    </p>
                    <p className="mt-1 text-lg font-extrabold text-[#FBBF24] font-mono-num">
                      {summary.totalCoinsSpent}
                    </p>
                  </div>
                  <div className="game-subpanel p-3">
                    <p className="text-[11px] font-bold text-[#94A3B8]">
                      {L('গড় কয়েন/ভিউ', 'Avg Coins/View', 'औसत कॉइन्स/व्यू')}
                    </p>
                    <p className="mt-1 text-lg font-extrabold text-[#38BDF8] font-mono-num">
                      {summary.avgCostPerView}
                    </p>
                  </div>
                </div>

                {summary.dailySeries.length > 0 && (
                  <div className="game-subpanel p-3.5">
                    <div className="grid grid-cols-7 gap-2 items-end h-28 pt-4">
                      {summary.dailySeries.map((day) => {
                        const heightPct =
                          day.views > 0
                            ? Math.max(14, Math.round((day.views / maxDayViews) * 100))
                            : 6;
                        return (
                          <div
                            key={day.date}
                            className="flex flex-col items-center justify-end h-full gap-1"
                          >
                            <span className="text-[10px] font-mono-num font-bold text-[#CBD5E1]">
                              {day.views}
                            </span>
                            <div className="w-full max-w-[28px] flex-1 flex items-end">
                              <div
                                className={`w-full rounded-t-md transition-all duration-300 ${
                                  day.views > 0
                                    ? 'bg-gradient-to-t from-[#15803D] to-[#4ADE80]'
                                    : 'bg-[#1E293B]'
                                }`}
                                style={{ height: `${heightPct}%` }}
                              />
                            </div>
                            <span className="text-[10px] font-mono-num text-[#94A3B8]">
                              {day.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          <div className="game-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-white font-mono-num">
                  {t('prof_links_title', { count: links.length })}
                </h2>
                <p className="text-xs font-medium text-[#CBD5E1] mt-1">{t('prof_links_desc')}</p>
              </div>
              <button
                type="button"
                disabled={links.length >= 10}
                onClick={() => {
                  setShowAddForm(true);
                  setError(null);
                  setLinkNotice(null);
                }}
                className="game-btn game-btn-gold h-11 px-4 text-xs sm:text-sm whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                {t('prof_add_link_btn')}
              </button>
            </div>

            {user.coins < minOwnerCost && (
              <div className="rounded-xl bg-[#2A1D09] border-2 border-[#D97706] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#FEF3C7]">
                <span>{t('prof_low_coins_warn', { min: minOwnerCost })}</span>
                <button
                  type="button"
                  onClick={onNavigateWallet}
                  className="game-btn game-btn-gold h-8 px-3 text-xs"
                >
                  {t('prof_recharge_arrow')}
                </button>
              </div>
            )}

            {linkNotice && (
              <div className="rounded-xl bg-[#0F4A28] border-2 border-[#22C55E] px-4 py-3 text-xs sm:text-sm font-bold text-white flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#6EE7B7] shrink-0" />
                  {linkNotice}
                </span>
                <button
                  type="button"
                  onClick={() => setLinkNotice(null)}
                  className="text-[#A7F3D0] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-[#4C1118] border-2 border-[#EF4444] px-4 py-3 text-xs sm:text-sm font-semibold text-red-100">
                {error}
              </div>
            )}

            {/* Add Adsterra Link Form */}
            {showAddForm && (
              <form onSubmit={handleAddLink} className="game-subpanel p-4 space-y-3 border-2 border-[#3B5284]">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-white">{t('prof_add_form_title')}</h3>
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="game-btn game-btn-slate h-8 px-2"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[#E2E8F0] mb-1">
                      {t('prof_url_label')}
                    </label>
                    <input
                      type="text"
                      required
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      placeholder="https://www.profitablecpmrate.com/..."
                      className="game-input w-full h-11 px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#E2E8F0] mb-1">
                      {t('prof_link_title_label')}
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Tech Offer Link 1"
                      className="game-input w-full h-11 px-3.5 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#E2E8F0] mb-1">
                      {t('prof_duration_label')}
                    </label>
                    <select
                      value={durationSeconds}
                      onChange={(e) => setDurationSeconds(Number(e.target.value))}
                      className="game-input w-full h-11 px-3.5 text-sm"
                    >
                      {DURATION_OPTIONS.map((sec) => {
                        const pricing = getDurationPricing(sec);
                        return (
                          <option key={sec} value={sec}>
                            {sec} {t('sec_unit')} ({pricing.cost} / +{pricing.reward} {t('coins_unit')})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>

                <div className="rounded-xl bg-[#0F2F23] border border-[#22C55E]/50 px-3 py-2 text-xs font-bold text-[#DCFCE7] font-mono-num">
                  {t('prof_link_preview_cost', {
                    cost: selectedPricing.cost,
                    reward: selectedPricing.reward,
                  })}
                </div>

                <div className="flex justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="game-btn game-btn-slate h-11 px-4 text-xs"
                  >
                    {t('btn_cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="game-btn game-btn-green h-11 px-5 text-xs sm:text-sm"
                  >
                    {submitting ? t('prof_saving') : t('prof_save_link')}
                  </button>
                </div>
              </form>
            )}

            {/* Existing Links List */}
            {links.length === 0 ? (
              <div className="game-subpanel border-dashed p-8 text-center">
                <p className="text-sm font-bold text-white">{t('prof_no_links')}</p>
                <p className="text-xs font-medium text-[#CBD5E1] mt-1">{t('prof_no_links_desc')}</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {links.map((link) => {
                  const boostCountdown = getCountdownParts(link.boost_expires_at ?? 0, now);
                  const isBoosted = boostCountdown.active;
                  const isNew = newlyAddedId === link.id;
                  return (
                    <div
                      key={link.id}
                      className={`rounded-xl border-2 p-3.5 flex flex-wrap items-center justify-between gap-3 transition-all ${
                        isNew
                          ? 'border-[#22C55E] bg-[#0F3822]'
                          : isBoosted
                          ? 'border-[#F59E0B] bg-[#242017]'
                          : 'border-[#293B60] bg-[#111A2E]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl border-2 flex items-center justify-center shrink-0 ${
                            isBoosted
                              ? 'bg-[#3D2B07] border-[#F59E0B] text-[#FBBF24]'
                              : 'bg-[#103825] border-[#22C55E]/60 text-[#4ADE80]'
                          }`}
                        >
                          {isBoosted ? (
                            <Zap className="w-4 h-4 fill-[#FBBF24] text-[#FBBF24]" />
                          ) : (
                            <Link2 className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-extrabold text-white truncate">
                              {link.title}
                            </span>
                            {isNew && (
                              <span className="px-2 py-0.5 rounded-md bg-[#15803D] text-white text-[11px] font-bold">
                                {t('prof_link_new_tag')}
                              </span>
                            )}
                            <span
                              className={`text-xs font-bold ${
                                link.status === 'active' ? 'text-[#4ADE80]' : 'text-[#FBBF24]'
                              }`}
                            >
                              ·{' '}
                              {link.status === 'active'
                                ? L('অ্যাক্টিভ', 'Active', 'सक्रिय')
                                : L('পজড', 'Paused', 'रुका हुआ')}
                            </span>
                            {isBoosted && (
                              <span className="text-xs font-bold text-[#FBBF24] font-mono-num">
                                · Boosted ({boostCountdown.hours}h {boostCountdown.min}m)
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-medium text-[#CBD5E1] truncate max-w-[260px] sm:max-w-sm">
                            {link.url}
                          </p>
                          <div className="flex items-center gap-2 text-xs font-semibold text-[#94A3B8] mt-0.5 tabular-nums">
                            <span>
                              {link.duration_seconds} {t('sec_unit')}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#FBBF24] font-bold">
                              {t('prof_views_got', { count: link.views_count })}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        {link.status === 'active' && (
                          <button
                            type="button"
                            disabled={boostingId === link.id}
                            onClick={() => void handleBoostLink(link)}
                            className="game-btn game-btn-gold h-9 px-3 text-xs font-mono-num"
                          >
                            <Zap className="w-3.5 h-3.5 fill-[#0F172A] text-[#0F172A]" />
                            <span>
                              {boostingId === link.id
                                ? '...'
                                : isBoosted
                                ? `+${boostDurationHours}h (${boostCostCoins})`
                                : t('prof_boost_btn', { cost: boostCostCoins })}
                            </span>
                          </button>
                        )}
                        <a
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={L('লিংক খুলুন', 'Open link', 'लिंक खोलें')}
                          className="game-btn game-btn-slate h-9 px-2.5"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(link)}
                          aria-label={
                            link.status === 'active'
                              ? L('পজ করুন', 'Pause link', 'लिंक रोकें')
                              : L('চালু করুন', 'Resume link', 'लिंक चालू करें')
                          }
                          className="game-btn game-btn-slate h-9 px-3 text-xs"
                        >
                          {link.status === 'active' ? (
                            <>
                              <PauseCircle className="w-4 h-4 text-[#FBBF24]" />
                              <span>{L('পজ', 'Pause', 'रोकें')}</span>
                            </>
                          ) : (
                            <>
                              <PlayCircle className="w-4 h-4 text-[#4ADE80]" />
                              <span>{L('চালু', 'Resume', 'चालू करें')}</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteLink(link)}
                          aria-label={L('লিংক মুছুন', 'Delete link', 'लिंक हटाएं')}
                          className="game-btn game-btn-red h-9 px-2.5"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
