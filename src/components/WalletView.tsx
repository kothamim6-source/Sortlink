import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  Check,
  Coins,
  Copy,
  CreditCard,
  Play,
  Ticket,
  Wallet,
} from 'lucide-react';
import { api, copyToClipboard } from '../api';
import { useLanguage } from '../i18n';
import type { AppSettings, PaymentItem, UserProfile, WithdrawalItem } from '../types';

interface WalletViewProps {
  user: UserProfile;
  settings: AppSettings;
  onUserUpdated: (user: UserProfile) => void;
  initialSection?: 'withdraw' | 'recharge' | 'subscribe';
  onNotify?: (type: 'success' | 'warning' | 'error', text: string) => void;
}

export function WalletView({
  user,
  settings,
  onUserUpdated,
  initialSection = 'withdraw',
  onNotify,
}: WalletViewProps) {
  const { t, L } = useLanguage();
  const [section, setSection] = useState<'withdraw' | 'recharge' | 'subscribe'>(initialSection);
  const [withdrawals, setWithdrawals] = useState<WithdrawalItem[]>([]);
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedNum, setCopiedNum] = useState<string | null>(null);
  const [redeemCodeInput, setRedeemCodeInput] = useState('');
  const [redeemingCode, setRedeemingCode] = useState(false);

  // Withdraw form
  const [wGateway, setWGateway] = useState<'bkash' | 'nagad'>('bkash');
  const [wAccount, setWAccount] = useState('');
  const [wCoins, setWCoins] = useState('');
  const [wSubmitting, setWSubmitting] = useState(false);

  // Recharge form
  const [rGateway, setRGateway] = useState<'bkash' | 'nagad'>('bkash');
  const [rBdt, setRBdt] = useState('100');
  const [rSender, setRSender] = useState('');
  const [rTrx, setRTrx] = useState('');
  const [rSubmitting, setRSubmitting] = useState(false);

  const coinsPer10Bdt = Number.parseInt(settings.coins_per_10_bdt, 10) || 100;
  const resolvePlanCoins = (customRaw: string | undefined, bdt: number) => {
    const custom = Number.parseInt(customRaw || '0', 10);
    if (Number.isFinite(custom) && custom > 0) return custom;
    return Math.round((bdt / 10) * coinsPer10Bdt);
  };

  // Subscription form
  const bdt1 = Math.max(1, Number.parseFloat(settings.plan_7d_bdt) || 150);
  const bdt2 = Math.max(1, Number.parseFloat(settings.plan_15d_bdt) || 280);
  const bdt3 = Math.max(1, Number.parseFloat(settings.plan_30d_bdt) || 500);
  const plansList = [
    {
      days: Math.max(1, Number.parseInt(settings.plan_1_days, 10) || 7),
      bdt: bdt1,
      coins: resolvePlanCoins(settings.plan_1_coins, bdt1),
    },
    {
      days: Math.max(1, Number.parseInt(settings.plan_2_days, 10) || 15),
      bdt: bdt2,
      coins: resolvePlanCoins(settings.plan_2_coins, bdt2),
    },
    {
      days: Math.max(1, Number.parseInt(settings.plan_3_days, 10) || 30),
      bdt: bdt3,
      coins: resolvePlanCoins(settings.plan_3_coins, bdt3),
    },
  ];
  const [sPlanDays, setSPlanDays] = useState<number>(plansList[2].days);
  const [sGateway, setSGateway] = useState<'bkash' | 'nagad'>('bkash');
  const [sSender, setSSender] = useState('');
  const [sTrx, setSTrx] = useState('');
  const [sSubmitting, setSSubmitting] = useState(false);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    if (!plansList.some((p) => p.days === sPlanDays)) {
      setSPlanDays(plansList[0].days);
    }
  }, [settings.plan_1_days, settings.plan_2_days, settings.plan_3_days, sPlanDays]);

  const loadWallet = useCallback(async () => {
    try {
      const res = await api.getWallet();
      setWithdrawals(Array.isArray(res?.withdrawals) ? res.withdrawals : []);
      setPayments(Array.isArray(res?.payments) ? res.payments : []);
    } catch {
      // handled cleanly
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWallet();
  }, [loadWallet]);

  const minWithdrawCoins = Number.parseInt(settings.min_withdraw_coins, 10) || 500;
  const selectedPlan = plansList.find((p) => p.days === sPlanDays) || plansList[0];

  const wCoinsNum = Math.max(0, Number.parseInt(wCoins || '0', 10) || 0);
  const wGrossBdt = (wCoinsNum / coinsPer10Bdt) * 10;
  const wVipLabel = user.vip?.label ?? 'Bronze';
  const wFeePercent =
    user.vip?.withdrawFeePercent ?? (Number.parseFloat(settings.vip_bronze_fee_pct) || 5);
  const wFeeBdt = (wGrossBdt * wFeePercent) / 100;
  const wNetBdt = Math.max(0, wGrossBdt - wFeeBdt);
  const userBdtBalance = ((user.coins / coinsPer10Bdt) * 10).toFixed(2);
  const rBdtNum = Math.max(0, Number.parseFloat(rBdt || '0') || 0);
  const rCoinsPreview = Math.round((rBdtNum / 10) * coinsPer10Bdt);

  const handleCopy = async (num: string) => {
    const ok = await copyToClipboard(num);
    if (ok) {
      setCopiedNum(num);
      onNotify?.(
        'success',
        L(`${num} নম্বর কপি হয়েছে!`, `${num} number copied!`, `${num} नंबर कॉपी हो गया!`)
      );
      window.setTimeout(() => setCopiedNum(null), 1800);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setWSubmitting(true);
    try {
      const res = await api.requestWithdraw({
        gateway: wGateway,
        accountNumber: wAccount,
        coinsAmount: wCoinsNum,
      });
      onUserUpdated(res.user);
      setWithdrawals((prev) => [res.withdrawal, ...prev]);
      setWCoins('');
      setWAccount('');
      const msg = L(
        'উইথড্র রিকুয়েস্ট সফলভাবে জমা হয়েছে! অ্যাডমিন যাচাই করে পেমেন্ট পাঠাবেন।',
        'Withdrawal request submitted! Admin will review and send payment soon.',
        'निकासी अनुरोध सफलतापूर्वक सबमिट हो गया! एडमिन सत्यापन के बाद पेमेंट भेजेंगे।'
      );
      setMessage({ type: 'success', text: msg });
      onNotify?.('success', msg);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : L(
              'উইথড্র রিকুয়েস্ট ব্যর্থ হয়েছে।',
              'Withdrawal request failed.',
              'निकासी अनुरोध विफल रहा।'
            );
      setMessage({ type: 'error', text: msg });
      onNotify?.('error', msg);
    } finally {
      setWSubmitting(false);
    }
  };

  const handleRecharge = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setRSubmitting(true);
    try {
      const res = await api.submitPayment({
        type: 'recharge',
        bdtAmount: rBdtNum,
        gateway: rGateway,
        senderNumber: rSender,
        trxId: rTrx,
      });
      setPayments((prev) => [res.payment, ...prev]);
      setRSender('');
      setRTrx('');
      const msg = L(
        'রিচার্জ রিকুয়েস্ট জমা হয়েছে! অ্যাডমিন অনুমোদন করলে কয়েন যোগ হবে।',
        'Recharge request submitted! Coins will be added after admin approval.',
        'रिचार्ज अनुरोध सबमिट हो गया! एडमिन की मंजूरी के बाद कॉइन्स जुड़ जाएंगे।'
      );
      setMessage({ type: 'success', text: msg });
      onNotify?.('success', msg);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : L('রিচার্জ জমা দেওয়া যায়নি।', 'Failed to submit recharge.', 'रिचार्ज सबमिट नहीं हो सका।');
      setMessage({ type: 'error', text: msg });
      onNotify?.('error', msg);
    } finally {
      setRSubmitting(false);
    }
  };

  const handleSubscribeBdt = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setSSubmitting(true);
    try {
      const res = await api.submitPayment({
        type: 'subscription',
        planDays: selectedPlan.days,
        bdtAmount: selectedPlan.bdt,
        gateway: sGateway,
        senderNumber: sSender,
        trxId: sTrx,
      });
      setPayments((prev) => [res.payment, ...prev]);
      setSSender('');
      setSTrx('');
      const msg = L(
        `${selectedPlan.days} দিনের অটো-প্লে সাবস্ক্রিপশন রিকুয়েস্ট জমা হয়েছে! অ্যাডমিন অনুমোদন করলেই চালু হবে।`,
        `${selectedPlan.days}-day Auto-Play subscription request submitted! It will activate upon admin approval.`,
        `${selectedPlan.days} दिनों के ऑटो-प्ले सब्सक्रिप्शन का अनुरोध सबमिट हो गया! एडमिन की मंजूरी पर सक्रिय होगा।`
      );
      setMessage({ type: 'success', text: msg });
      onNotify?.('success', msg);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : L(
              'সাবস্ক্রিপশন রিকুয়েস্ট ব্যর্থ হয়েছে।',
              'Subscription request failed.',
              'सब्सक्रिप्शन अनुरोध विफल रहा।'
            );
      setMessage({ type: 'error', text: msg });
      onNotify?.('error', msg);
    } finally {
      setSSubmitting(false);
    }
  };

  const handleRedeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = redeemCodeInput.trim().toUpperCase();
    if (!cleaned) return;
    setMessage(null);
    setRedeemingCode(true);
    try {
      const res = await api.redeemCode(cleaned);
      onUserUpdated(res.user);
      setRedeemCodeInput('');
      const msg = t('redeem_success', { code: res.code, coins: res.coinsAwarded });
      setMessage({ type: 'success', text: msg });
      onNotify?.('success', msg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Redeem failed.';
      setMessage({ type: 'error', text: msg });
      onNotify?.('error', msg);
    } finally {
      setRedeemingCode(false);
    }
  };

  return (
    <div className="space-y-5 pb-24 lg:pb-8">
      {/* Wallet Summary Banner */}
      <div className="game-panel bg-gradient-to-r from-[#162D34] via-[#18243E] to-[#1D2D50] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#F59E0B]/20 border-2 border-[#F59E0B]/50 flex items-center justify-center shrink-0">
            <Wallet className="w-6 h-6 text-[#FBBF24]" />
          </div>
          <div>
            <p className="text-xs sm:text-sm text-[#CBD5E1] font-bold">{t('wal_balance_label')}</p>
            <div className="flex items-baseline gap-3 mt-1">
              <span className="text-2xl sm:text-3xl font-extrabold font-mono-num text-[#FBBF24]">
                {user.coins} {t('coins_unit')}
              </span>
              <span className="text-sm text-[#6EE7B7] font-mono-num font-bold">
                = ৳{userBdtBalance} {t('bdt_word')}
              </span>
            </div>
          </div>
        </div>
        <div className="text-xs text-[#E2E8F0] font-mono-num font-semibold game-subpanel px-3.5 py-2">
          {t('wal_rate_line', { rate: coinsPer10Bdt, min: minWithdrawCoins })}
        </div>
      </div>

      {/* Section Switcher */}
      <div className="flex items-center gap-2 p-1.5 game-subpanel w-full sm:w-fit overflow-x-auto">
        <button
          type="button"
          onClick={() => {
            setSection('withdraw');
            setMessage(null);
          }}
          className={`game-btn h-10 px-4 text-xs whitespace-nowrap shrink-0 ${
            section === 'withdraw' ? 'game-btn-gold' : 'game-btn-slate'
          }`}
        >
          <ArrowDownToLine className="w-4 h-4" />
          {t('wal_tab_withdraw')}
        </button>
        <button
          type="button"
          onClick={() => {
            setSection('recharge');
            setMessage(null);
          }}
          className={`game-btn h-10 px-4 text-xs whitespace-nowrap shrink-0 ${
            section === 'recharge' ? 'game-btn-gold' : 'game-btn-slate'
          }`}
        >
          <Coins className="w-4 h-4" />
          {t('wal_tab_recharge')}
        </button>
        <button
          type="button"
          onClick={() => {
            setSection('subscribe');
            setMessage(null);
          }}
          className={`game-btn h-10 px-4 text-xs whitespace-nowrap shrink-0 ${
            section === 'subscribe' ? 'game-btn-gold' : 'game-btn-slate'
          }`}
        >
          <Play className="w-4 h-4" />
          {t('wal_tab_subscribe')}
        </button>
      </div>

      {message && (
        <div
          className={`rounded-xl px-4 py-3 text-xs sm:text-sm font-bold border-2 ${
            message.type === 'success'
              ? 'bg-[#0F4A28] border-[#22C55E] text-white'
              : 'bg-[#4C1118] border-[#EF4444] text-red-100'
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Active Form */}
        <div className="lg:col-span-6">
          {section === 'withdraw' && (
            <form onSubmit={handleWithdraw} className="game-panel p-5 space-y-4">
              <div>
                <h2 className="text-base font-extrabold text-white">{t('wal_withdraw_title')}</h2>
                <p className="text-xs text-[#CBD5E1] mt-0.5">{t('wal_withdraw_desc')}</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#E2E8F0] mb-2">
                  {t('wal_select_gateway')}
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setWGateway('bkash')}
                    className={`h-12 rounded-xl border-2 border-b-4 font-extrabold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer active:translate-y-0.5 ${
                      wGateway === 'bkash'
                        ? 'border-[#E2136E] bg-[#3B1026] text-[#FF7AB8]'
                        : 'border-[#293B60] bg-[#111A2E] text-[#CBD5E1]'
                    }`}
                  >
                    <CreditCard className="w-4 h-4" />
                    bKash
                  </button>
                  <button
                    type="button"
                    onClick={() => setWGateway('nagad')}
                    className={`h-12 rounded-xl border-2 border-b-4 font-extrabold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer active:translate-y-0.5 ${
                      wGateway === 'nagad'
                        ? 'border-[#F7941D] bg-[#3B2308] text-[#FDBA74]'
                        : 'border-[#293B60] bg-[#111A2E] text-[#CBD5E1]'
                    }`}
                  >
                    <CreditCard className="w-4 h-4" />
                    Nagad
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#E2E8F0] mb-1.5">
                  {t('wal_personal_num', { gw: wGateway === 'bkash' ? 'bKash' : 'Nagad' })}
                </label>
                <input
                  type="tel"
                  required
                  value={wAccount}
                  onChange={(e) => setWAccount(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="game-input w-full h-11 px-3.5 text-sm font-mono-num"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-[#E2E8F0]">
                    {t('wal_coins_amt', { min: minWithdrawCoins })}
                  </label>
                  <button
                    type="button"
                    onClick={() => setWCoins(String(user.coins))}
                    className="text-xs font-bold text-[#FBBF24] hover:underline cursor-pointer"
                  >
                    {t('wal_all_coins', { coins: user.coins })}
                  </button>
                </div>
                <input
                  type="number"
                  required
                  min={minWithdrawCoins}
                  max={Math.max(minWithdrawCoins, user.coins)}
                  value={wCoins}
                  onChange={(e) => setWCoins(e.target.value)}
                  placeholder={String(minWithdrawCoins)}
                  className="game-input w-full h-11 px-3.5 text-sm font-mono-num"
                />
                <div className="mt-2.5 game-subpanel p-3.5 space-y-1.5 text-xs font-mono-num">
                  <div className="flex items-center justify-between text-[#CBD5E1]">
                    <span>{t('wal_gross')}</span>
                    <span>৳{wGrossBdt.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[#CBD5E1]">
                    <span>{t('wal_fee', { tier: wVipLabel, pct: wFeePercent })}</span>
                    <span>-৳{wFeeBdt.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center justify-between pt-1.5 border-t border-[#293B60] font-extrabold text-[#4ADE80]">
                    <span>{t('wal_net')}</span>
                    <span>
                      ৳{wNetBdt.toFixed(2)} {t('bdt_word')}
                    </span>
                  </div>
                  {wFeePercent > 0 && (
                    <p className="text-xs text-[#FBBF24] pt-0.5 font-sans font-semibold">
                      {t('wal_vip_tip')}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={wSubmitting || user.coins < minWithdrawCoins}
                className="game-btn game-btn-green w-full h-12 text-sm"
              >
                {wSubmitting ? t('wal_submitting') : t('wal_withdraw_submit')}
              </button>
            </form>
          )}

          {section === 'recharge' && (
            <form onSubmit={handleRecharge} className="game-panel p-5 space-y-4">
              <div>
                <h2 className="text-base font-extrabold text-white">{t('wal_recharge_title')}</h2>
                <p className="text-xs text-[#CBD5E1] mt-0.5">{t('wal_recharge_desc')}</p>
              </div>

              {/* Admin bKash/Nagad Receiver Numbers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  { id: 'bkash' as const, label: 'bKash (Personal)', num: settings.bkash_number },
                  { id: 'nagad' as const, label: 'Nagad (Personal)', num: settings.nagad_number },
                ].map((gw) => (
                  <div
                    key={gw.id}
                    className="game-subpanel p-3 flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-xs font-bold text-[#CBD5E1]">{gw.label}</p>
                      <p className="text-sm font-extrabold text-white font-mono-num">{gw.num}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopy(gw.num)}
                      className={`game-btn h-9 px-3 text-xs ${
                        copiedNum === gw.num ? 'game-btn-gold' : 'game-btn-green'
                      }`}
                    >
                      {copiedNum === gw.num ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          {t('btn_copied')}
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          {t('btn_copy')}
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRGateway('bkash')}
                  className={`h-11 rounded-xl border-2 border-b-4 font-extrabold text-xs cursor-pointer transition-all ${
                    rGateway === 'bkash'
                      ? 'border-[#E2136E] bg-[#3B1026] text-[#FF7AB8]'
                      : 'border-[#293B60] bg-[#111A2E] text-[#CBD5E1]'
                  }`}
                >
                  {L('bKash দিয়ে পাঠিয়েছি', 'Sent via bKash', 'bKash से भेजा है')}
                </button>
                <button
                  type="button"
                  onClick={() => setRGateway('nagad')}
                  className={`h-11 rounded-xl border-2 border-b-4 font-extrabold text-xs cursor-pointer transition-all ${
                    rGateway === 'nagad'
                      ? 'border-[#F7941D] bg-[#3B2308] text-[#FDBA74]'
                      : 'border-[#293B60] bg-[#111A2E] text-[#CBD5E1]'
                  }`}
                >
                  {L('Nagad দিয়ে পাঠিয়েছি', 'Sent via Nagad', 'Nagad से भेजा है')}
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#E2E8F0] mb-1.5">
                  {t('wal_bdt_amt')}
                </label>
                <div className="grid grid-cols-4 gap-2 mb-2.5">
                  {['50', '100', '250', '500'].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setRBdt(amt)}
                      className={`game-btn h-10 text-xs font-mono-num ${
                        rBdt === amt ? 'game-btn-gold' : 'game-btn-slate'
                      }`}
                    >
                      ৳{amt}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  required
                  min={10}
                  value={rBdt}
                  onChange={(e) => setRBdt(e.target.value)}
                  className="game-input w-full h-11 px-3.5 text-sm font-mono-num"
                />
                <p className="mt-1.5 text-xs font-extrabold text-[#4ADE80] font-mono-num">
                  {t('wal_will_get', { coins: rCoinsPreview })}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#E2E8F0] mb-1">
                    {t('wal_sender_num')}
                  </label>
                  <input
                    type="tel"
                    required
                    value={rSender}
                    onChange={(e) => setRSender(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="game-input w-full h-11 px-3.5 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#E2E8F0] mb-1">
                    {t('wal_trx_id')}
                  </label>
                  <input
                    type="text"
                    required
                    value={rTrx}
                    onChange={(e) => setRTrx(e.target.value)}
                    placeholder="BKA8X92KL"
                    className="game-input w-full h-11 px-3.5 text-sm font-mono-num uppercase"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={rSubmitting}
                className="game-btn game-btn-green w-full h-12 text-sm"
              >
                {rSubmitting ? t('wal_submitting') : t('wal_recharge_submit')}
              </button>
            </form>
          )}

          {section === 'subscribe' && (
            <div className="game-panel p-5 space-y-4">
              <div>
                <h2 className="text-base font-extrabold text-white">{t('wal_sub_title')}</h2>
                <p className="text-xs text-[#CBD5E1] mt-0.5">{t('wal_sub_desc')}</p>
              </div>

              {settings.auto_play_enabled !== 'true' ? (
                <div className="rounded-xl bg-[#2A1D09] border-2 border-[#D97706] p-4 text-xs font-bold text-[#FEF3C7]">
                  {t('wal_sub_disabled')}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2.5">
                    {plansList.map((plan) => (
                      <button
                        key={plan.days}
                        type="button"
                        onClick={() => setSPlanDays(plan.days)}
                        className={`rounded-xl p-3 border-2 border-b-4 text-left transition-all cursor-pointer ${
                          selectedPlan.days === plan.days
                            ? 'border-[#22C55E] bg-[#0F3F23]'
                            : 'border-[#293B60] bg-[#111A2E]'
                        }`}
                      >
                        <p className="text-sm font-extrabold text-white">
                          {plan.days} {t('days_unit')}
                        </p>
                        <p className="text-lg font-extrabold text-[#FBBF24] font-mono-num mt-0.5">
                          ৳{plan.bdt}
                        </p>
                        <p className="text-[11px] text-[#4ADE80] font-semibold mt-0.5">
                          bKash / Nagad
                        </p>
                      </button>
                    ))}
                  </div>

                  <div className="border-t border-[#293B60] pt-4">
                    <p className="text-xs font-extrabold text-white mb-2.5">
                      {t('wal_sub_or_bdt', { bdt: selectedPlan.bdt })}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3 text-xs">
                      <div className="game-subpanel p-2.5 flex items-center justify-between gap-2">
                        <span className="font-mono-num text-white">bKash: {settings.bkash_number}</span>
                        <button
                          type="button"
                          onClick={() => void handleCopy(settings.bkash_number)}
                          className={`game-btn h-8 px-2.5 text-xs ${
                            copiedNum === settings.bkash_number ? 'game-btn-gold' : 'game-btn-slate'
                          }`}
                        >
                          {copiedNum === settings.bkash_number ? t('btn_copied') : t('btn_copy')}
                        </button>
                      </div>
                      <div className="game-subpanel p-2.5 flex items-center justify-between gap-2">
                        <span className="font-mono-num text-white">Nagad: {settings.nagad_number}</span>
                        <button
                          type="button"
                          onClick={() => void handleCopy(settings.nagad_number)}
                          className={`game-btn h-8 px-2.5 text-xs ${
                            copiedNum === settings.nagad_number ? 'game-btn-gold' : 'game-btn-slate'
                          }`}
                        >
                          {copiedNum === settings.nagad_number ? t('btn_copied') : t('btn_copy')}
                        </button>
                      </div>
                    </div>

                    <form onSubmit={handleSubscribeBdt} className="space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setSGateway('bkash')}
                          className={`h-10 rounded-xl border-2 border-b-4 font-extrabold text-xs cursor-pointer ${
                            sGateway === 'bkash'
                              ? 'border-[#E2136E] bg-[#3B1026] text-[#FF7AB8]'
                              : 'border-[#293B60] bg-[#111A2E] text-[#CBD5E1]'
                          }`}
                        >
                          bKash
                        </button>
                        <button
                          type="button"
                          onClick={() => setSGateway('nagad')}
                          className={`h-10 rounded-xl border-2 border-b-4 font-extrabold text-xs cursor-pointer ${
                            sGateway === 'nagad'
                              ? 'border-[#F7941D] bg-[#3B2308] text-[#FDBA74]'
                              : 'border-[#293B60] bg-[#111A2E] text-[#CBD5E1]'
                          }`}
                        >
                          Nagad
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="tel"
                          required
                          value={sSender}
                          onChange={(e) => setSSender(e.target.value)}
                          placeholder="01XXXXXXXXX"
                          className="game-input h-11 px-3.5 text-sm font-mono-num"
                        />
                        <input
                          type="text"
                          required
                          value={sTrx}
                          onChange={(e) => setSTrx(e.target.value)}
                          placeholder={t('wal_trx_id')}
                          className="game-input h-11 px-3.5 text-sm font-mono-num uppercase"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={sSubmitting}
                        className="game-btn game-btn-green w-full h-12 text-sm"
                      >
                        {sSubmitting ? t('wal_submitting') : t('wal_sub_submit')}
                      </button>
                    </form>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Right: Redeem Code + History Tables */}
        <div className="lg:col-span-6 space-y-4">
          <form onSubmit={handleRedeemCode} className="game-panel p-5 space-y-2.5">
            <div className="flex items-center gap-2">
              <Ticket className="w-4 h-4 text-[#FBBF24]" />
              <h3 className="text-sm font-extrabold text-white">{t('redeem_title')}</h3>
            </div>
            <p className="text-xs text-[#CBD5E1]">{t('redeem_desc')}</p>
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                required
                value={redeemCodeInput}
                onChange={(e) => setRedeemCodeInput(e.target.value.toUpperCase())}
                placeholder={t('redeem_placeholder')}
                className="game-input flex-1 h-11 px-3 text-xs font-mono-num uppercase"
              />
              <button
                type="submit"
                disabled={redeemingCode || !redeemCodeInput.trim()}
                className="game-btn game-btn-gold h-11 px-4 text-xs shrink-0"
              >
                {redeemingCode ? t('btn_wait') : t('redeem_btn')}
              </button>
            </div>
          </form>

          <div className="game-panel p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-white">{t('wal_hist_withdraw')}</h3>
            {loading ? (
              <div className="h-24 rounded-xl bg-[#111A2E] animate-pulse" />
            ) : withdrawals.length === 0 ? (
              <p className="text-xs text-[#CBD5E1]">{t('wal_hist_withdraw_empty')}</p>
            ) : (
              <div className="divide-y divide-[#253659]">
                {withdrawals.map((w) => (
                  <div key={w.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-bold text-white font-mono-num">
                        {w.gateway.toUpperCase()} · {w.account_number}
                      </p>
                      <p className="text-[#CBD5E1] font-mono-num">
                        {w.coins_amount} {t('coins_unit')} = ৳{w.bdt_amount}
                        {w.fee_percent !== undefined ? ` (${w.fee_percent}%)` : ''}
                        {w.admin_note ? ` · ${w.admin_note}` : ''}
                      </p>
                    </div>
                    <span
                      className={`font-extrabold capitalize ${
                        w.status === 'approved'
                          ? 'text-[#4ADE80]'
                          : w.status === 'rejected'
                          ? 'text-[#F87171]'
                          : 'text-[#FBBF24]'
                      }`}
                    >
                      {w.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="game-panel p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-white">{t('wal_hist_payment')}</h3>
            {loading ? (
              <div className="h-24 rounded-xl bg-[#111A2E] animate-pulse" />
            ) : payments.length === 0 ? (
              <p className="text-xs text-[#CBD5E1]">{t('wal_hist_payment_empty')}</p>
            ) : (
              <div className="divide-y divide-[#253659]">
                {payments.map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-bold text-white font-mono-num">
                        {p.type === 'subscription'
                          ? `${p.plan_days} ${t('days_unit')} ${L('অটো-প্লে', 'Auto-Play', 'ऑटो-प्ले')}`
                          : `+${p.coins_amount} ${t('coins_unit')}`}{' '}
                        · ৳{p.bdt_amount}
                      </p>
                      <p className="text-[#CBD5E1] font-mono-num">
                        {p.gateway.toUpperCase()} · TrxID: {p.trx_id}
                      </p>
                    </div>
                    <span
                      className={`font-extrabold capitalize ${
                        p.status === 'approved'
                          ? 'text-[#4ADE80]'
                          : p.status === 'rejected'
                          ? 'text-[#F87171]'
                          : 'text-[#FBBF24]'
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
