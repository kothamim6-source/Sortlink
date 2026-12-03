import React, { useCallback, useEffect, useState } from 'react';
import { Award, Crown, RefreshCw, Trophy } from 'lucide-react';
import { api } from '../api';
import { useLanguage } from '../i18n';
import type {
  LeaderboardEntry,
  UserProfile,
  WeeklyPrizeRecord,
  WeeklyPrizesConfig,
} from '../types';
import { GamingAvatar } from './GamingAvatar';

interface LeaderboardViewProps {
  currentUser: UserProfile | null;
}

export function LeaderboardView({ currentUser }: LeaderboardViewProps) {
  const { t, L } = useLanguage();
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [todayLabel, setTodayLabel] = useState('');
  const [weekLabel, setWeekLabel] = useState('');
  const [monthLabel, setMonthLabel] = useState('');
  const [daily, setDaily] = useState<LeaderboardEntry[]>([]);
  const [weekly, setWeekly] = useState<LeaderboardEntry[]>([]);
  const [monthly, setMonthly] = useState<LeaderboardEntry[]>([]);
  const [weeklyPrizes, setWeeklyPrizes] = useState<WeeklyPrizesConfig | null>(null);
  const [lastWinners, setLastWinners] = useState<WeeklyPrizeRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLeaderboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getLeaderboard();
      setTodayLabel(typeof res?.today === 'string' ? res.today : '');
      setWeekLabel(typeof res?.week === 'string' ? res.week : '');
      setMonthLabel(typeof res?.month === 'string' ? res.month : '');
      setDaily(Array.isArray(res?.daily) ? res.daily : []);
      setWeekly(Array.isArray(res?.weekly) ? res.weekly : []);
      setMonthly(Array.isArray(res?.monthly) ? res.monthly : []);
      setWeeklyPrizes(res?.weeklyPrizes ?? null);
      setLastWinners(res?.lastWinners ?? null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : L('লিডারবোর্ড লোড করা যায়নি।', 'Failed to load leaderboard.', 'लीडरबोर्ड लोड नहीं हो सका।')
      );
    } finally {
      setLoading(false);
    }
  }, [L]);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  const rows = period === 'daily' ? daily : period === 'weekly' ? weekly : monthly;

  return (
    <div className="space-y-4 pb-24 lg:pb-8 max-w-4xl mx-auto">
      {/* Header Banner */}
      <div className="game-panel bg-gradient-to-r from-[#18243E] via-[#1C2C4E] to-[#163434] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#F59E0B]/20 border-2 border-[#F59E0B]/50 flex items-center justify-center shrink-0">
            <Trophy className="w-6 h-6 text-[#FBBF24]" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-white">{t('lb_title')}</h1>
            <p className="text-xs sm:text-sm text-[#CBD5E1] mt-0.5">{t('lb_subtitle')}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadLeaderboard()}
          className="game-btn game-btn-slate h-10 px-4 text-xs whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          {t('btn_refresh')}
        </button>
      </div>

      {/* Weekly Prize Pool Card */}
      {weeklyPrizes?.enabled && (
        <div className="game-panel p-4 sm:p-5 space-y-3 border border-[#F59E0B]/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-[#FBBF24]" />
              <h2 className="text-sm sm:text-base font-extrabold text-white">
                {L('সাপ্তাহিক সেরা পুরস্কার পুল', 'Weekly Prize Pool', 'साप्ताहिक पुरस्कार पूल')} (
                {weekLabel || L('চলতি সপ্তাহ', 'Current Week', 'इस सप्ताह')})
              </h2>
            </div>
            <span className="text-xs font-semibold text-[#94A3B8]">
              {L(
                'প্রতি সপ্তাহ শেষে শীর্ষ ৩ জন অটোমেটিক কয়েন পুরস্কার পান',
                'Top 3 earners receive automatic coin prizes every week',
                'हर सप्ताह के अंत में शीर्ष 3 को स्वचालित कॉइन पुरस्कार मिलते हैं'
              )}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="game-subpanel p-3 border border-[#F59E0B]/50 bg-[#2A200B]">
              <p className="text-xs font-extrabold text-[#FBBF24]">
                {L('১ম স্থান', '1st Place', 'पहला स्थान')}
              </p>
              <p className="mt-1 text-lg sm:text-xl font-extrabold text-white font-mono-num">
                +{weeklyPrizes.prize1}
              </p>
              <p className="text-[11px] text-[#FEF3C7]">{t('coins_unit')}</p>
            </div>
            <div className="game-subpanel p-3 border border-[#94A3B8]/50 bg-[#1B263B]">
              <p className="text-xs font-extrabold text-[#E2E8F0]">
                {L('২য় স্থান', '2nd Place', 'दूसरा स्थान')}
              </p>
              <p className="mt-1 text-lg sm:text-xl font-extrabold text-white font-mono-num">
                +{weeklyPrizes.prize2}
              </p>
              <p className="text-[11px] text-[#CBD5E1]">{t('coins_unit')}</p>
            </div>
            <div className="game-subpanel p-3 border border-[#D97706]/50 bg-[#26180E]">
              <p className="text-xs font-extrabold text-[#F59E0B]">
                {L('৩য় স্থান', '3rd Place', 'तीसरा स्थान')}
              </p>
              <p className="mt-1 text-lg sm:text-xl font-extrabold text-white font-mono-num">
                +{weeklyPrizes.prize3}
              </p>
              <p className="text-[11px] text-[#FDE68A]">{t('coins_unit')}</p>
            </div>
          </div>

          {lastWinners && lastWinners.winners.length > 0 && (
            <div className="pt-2 border-t border-[#2B3E66] flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#CBD5E1]">
              <span className="font-bold text-[#4ADE80]">
                {L('সর্বশেষ বিজয়ী', 'Latest Winners', 'पिछले विजेता')} ({lastWinners.week}):
              </span>
              {lastWinners.winners.map((w) => (
                <span key={w.uid} className="font-mono-num">
                  #{w.rank} {w.name} (+{w.prize_coins})
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Period Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-2 p-1.5 game-subpanel">
          <button
            type="button"
            onClick={() => setPeriod('daily')}
            className={`game-btn h-10 px-3.5 text-xs whitespace-nowrap ${
              period === 'daily' ? 'game-btn-gold' : 'game-btn-slate'
            }`}
          >
            {t('lb_daily_top')} {todayLabel ? `(${todayLabel})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setPeriod('weekly')}
            className={`game-btn h-10 px-3.5 text-xs whitespace-nowrap ${
              period === 'weekly' ? 'game-btn-gold' : 'game-btn-slate'
            }`}
          >
            {L('সাপ্তাহিক সেরা', 'Weekly Top 10', 'साप्ताहिक टॉप 10')} {weekLabel ? `(${weekLabel})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setPeriod('monthly')}
            className={`game-btn h-10 px-3.5 text-xs whitespace-nowrap ${
              period === 'monthly' ? 'game-btn-gold' : 'game-btn-slate'
            }`}
          >
            {t('lb_monthly_top')} {monthLabel ? `(${monthLabel})` : ''}
          </button>
        </div>

        {currentUser && (
          <div className="text-xs font-bold text-[#FCD34D] game-subpanel px-3.5 py-2.5 font-mono-num">
            {period === 'daily'
              ? t('lb_my_daily', {
                  coins: currentUser.daily_coins_earned,
                  ads: currentUser.daily_ads_count,
                })
              : period === 'weekly'
              ? L(
                  `চলতি সপ্তাহ: +${currentUser.weekly_coins_earned ?? 0} কয়েন · ${currentUser.weekly_ads_count ?? 0} এড`,
                  `This week: +${currentUser.weekly_coins_earned ?? 0} coins · ${currentUser.weekly_ads_count ?? 0} ads`,
                  `इस सप्ताह: +${currentUser.weekly_coins_earned ?? 0} कॉइन्स · ${currentUser.weekly_ads_count ?? 0} विज्ञापन`
                )
              : t('lb_my_monthly', {
                  coins: currentUser.monthly_coins_earned,
                  ads: currentUser.monthly_ads_count,
                })}
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl bg-[#4C1118] border-2 border-[#EF4444] px-4 py-3 text-xs font-semibold text-red-100">
          {error}
        </div>
      )}

      {/* Ranked Table */}
      <div className="game-panel overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 rounded-xl bg-[#111A2E] animate-pulse" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center">
            <Award className="w-9 h-9 text-[#FBBF24] mx-auto mb-2" />
            <p className="text-sm font-bold text-white">{t('lb_empty_title')}</p>
            <p className="text-xs text-[#CBD5E1] mt-1">{t('lb_empty_desc')}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#111A2E] text-[#CBD5E1] border-b-2 border-[#293B60]">
                <tr>
                  <th className="py-3 px-4 font-bold w-16">{t('lb_col_rank')}</th>
                  <th className="py-3 px-4 font-bold">{t('lb_col_user')}</th>
                  <th className="py-3 px-4 font-bold text-right">{t('lb_col_ads')}</th>
                  <th className="py-3 px-4 font-bold text-right">{t('lb_col_coins')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#253659]">
                {rows.map((entry) => {
                  const isMe = currentUser?.uid === entry.uid;
                  return (
                    <tr
                      key={entry.uid}
                      className={isMe ? 'bg-[#113B2A]/70' : 'hover:bg-[#1E2D4D]'}
                    >
                      <td className="py-3.5 px-4 font-bold font-mono-num">
                        <span
                          className={`inline-flex items-center justify-center w-8 h-8 rounded-xl text-xs font-extrabold border-b-2 ${
                            entry.rank === 1
                              ? 'bg-[#F59E0B] border-[#B45309] text-[#0F172A]'
                              : entry.rank === 2
                              ? 'bg-[#E2E8F0] border-[#94A3B8] text-[#0F172A]'
                              : entry.rank === 3
                              ? 'bg-[#D97706] border-[#78350F] text-white'
                              : 'bg-[#111A2E] border-[#293B60] text-[#CBD5E1]'
                          }`}
                        >
                          #{entry.rank}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <GamingAvatar avatarId={entry.avatar_id} size="sm" />
                          <div className="min-w-0">
                            <p className="font-bold text-white truncate">
                              {entry.name} {isMe ? t('lb_you_tag') : ''}
                            </p>
                            <p className="text-xs text-[#94A3B8] font-mono-num">
                              UID: {entry.uid}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-bold text-[#E2E8F0]">
                        {entry.ads_viewed}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-extrabold text-[#FBBF24]">
                        +{entry.coins_earned}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
