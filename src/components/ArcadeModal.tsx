import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Brain,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Flame,
  Hammer,
  Sparkles,
  Ticket,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import { useLanguage } from '../i18n';
import type {
  AppSettings,
  GamesOverviewResponse,
  QuizStateInfo,
  UserProfile,
} from '../types';

export type ArcadeTab = 'raffle' | 'quiz' | 'tap';

interface ArcadeModalProps {
  isOpen: boolean;
  initialTab: ArcadeTab;
  user: UserProfile | null;
  settings: AppSettings;
  onClose: () => void;
  onRequireAuth: () => void;
  onUserUpdated: (user: UserProfile) => void;
  onNotify?: (type: 'success' | 'warning' | 'error', text: string) => void;
}

interface QuizFeedbackState {
  selectedIndex: number;
  correctIndex: number;
  correct: boolean;
  coinsAwarded: number;
  questionBn: string;
  optionsBn: string[];
}

function playTapTick(combo: number): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const freq = Math.min(1100, 320 + combo * 14);
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.05, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
  } catch {
    // ignore audio restrictions
  }
}

function playRewardChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.07;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.09, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  } catch {
    // ignore
  }
}

function formatCountdown(msLeft: number): string {
  const sec = Math.max(0, Math.ceil(msLeft / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h > 0
    ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ArcadeModal({
  isOpen,
  initialTab,
  user,
  onClose,
  onRequireAuth,
  onUserUpdated,
  onNotify,
}: ArcadeModalProps) {
  const { t, L } = useLanguage();
  const [activeTab, setActiveTab] = useState<ArcadeTab>(initialTab);
  const [overview, setOverview] = useState<GamesOverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Raffle states
  const [ticketCount, setTicketCount] = useState(1);
  const [buyingTickets, setBuyingTickets] = useState(false);

  // Quiz states
  const [quizState, setQuizState] = useState<QuizStateInfo | null>(null);
  const [answeringQuiz, setAnsweringQuiz] = useState(false);
  const [quizFeedback, setQuizFeedback] = useState<QuizFeedbackState | null>(null);

  // Tap Miner states
  const [tapPhase, setTapPhase] = useState<'idle' | 'playing' | 'claiming' | 'result'>('idle');
  const [tapSessionId, setTapSessionId] = useState<string | null>(null);
  const [tapEndTimeMs, setTapEndTimeMs] = useState(0);
  const [tapSecondsLeft, setTapSecondsLeft] = useState(10);
  const [tapCount, setTapCount] = useState(0);
  const [tapBurstScale, setTapBurstScale] = useState(false);
  const [tapLastResult, setTapLastResult] = useState<{ taps: number; coinsAwarded: number } | null>(
    null
  );

  const tapClaimedRef = useRef(false);
  const tapCountRef = useRef(0);
  tapCountRef.current = tapCount;
  const tapSessionRef = useRef<string | null>(null);
  tapSessionRef.current = tapSessionId;
  const tapBurstTimerRef = useRef<number | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await api.getGamesOverview();
      setOverview(data);
      setQuizState(data.quiz);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : L('গেম ডেটা লোড করা যায়নি।', 'Failed to load game data.', 'गेम डेटा लोड नहीं हो सका।')
      );
    } finally {
      setLoading(false);
    }
  }, [L]);

  useEffect(() => {
    if (!isOpen) {
      setTapPhase('idle');
      setTapSessionId(null);
      setTapCount(0);
      setTapLastResult(null);
      setQuizFeedback(null);
      setErrorMsg(null);
      return;
    }
    setActiveTab(initialTab);
    void loadOverview();
  }, [isOpen, initialTab, loadOverview]);

  useEffect(() => {
    if (!isOpen) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => {
      window.clearInterval(id);
      if (tapBurstTimerRef.current) {
        window.clearTimeout(tapBurstTimerRef.current);
        tapBurstTimerRef.current = null;
      }
    };
  }, [isOpen]);

  const submitTapResult = useCallback(
    async (sessionId: string, tapsToSubmit: number) => {
      if (tapClaimedRef.current) return;
      tapClaimedRef.current = true;
      setTapPhase('claiming');
      setErrorMsg(null);

      try {
        const res = await api.claimTapGame(sessionId, tapsToSubmit);
        onUserUpdated(res.user);
        setTapLastResult({ taps: res.taps, coinsAwarded: res.coinsAwarded });
        setTapPhase('result');
        setOverview((prev) =>
          prev
            ? {
                ...prev,
                tapGame: {
                  ...prev.tapGame,
                  lastPlayedAt: Date.now(),
                  nextPlayAt: res.nextPlayAt,
                },
              }
            : prev
        );
        if (res.coinsAwarded > 0) {
          playRewardChime();
          onNotify?.(
            'success',
            L(
              `ট্যাপ মাইনিং চ্যালেঞ্জে ${res.taps} ট্যাপ করে +${res.coinsAwarded} কয়েন জিতেছেন!`,
              `Scored ${res.taps} taps and won +${res.coinsAwarded} coins in Tap Miner!`,
              `टैप माइनर में ${res.taps} टैप करके +${res.coinsAwarded} कॉइन्स जीते!`
            )
          );
        }
      } catch (err) {
        setTapPhase('idle');
        setErrorMsg(
          err instanceof Error
            ? err.message
            : L(
                'ট্যাপ রিওয়ার্ড সংগ্রহ করা যায়নি।',
                'Could not claim tap reward.',
                'टैप रिवॉर्ड क्लेम नहीं हो सका।'
              )
        );
      }
    },
    [L, onNotify, onUserUpdated]
  );

  // Wall-clock 10s timer for Tap Miner
  useEffect(() => {
    if (!isOpen || tapPhase !== 'playing' || !tapSessionRef.current) return;

    const tick = () => {
      const remainingMs = tapEndTimeMs - Date.now();
      if (remainingMs <= 0) {
        setTapSecondsLeft(0);
        const sess = tapSessionRef.current;
        if (sess && !tapClaimedRef.current) {
          void submitTapResult(sess, tapCountRef.current);
        }
      } else {
        setTapSecondsLeft(Math.max(1, Math.ceil(remainingMs / 1000)));
      }
    };

    tick();
    const intervalId = window.setInterval(tick, 120);
    return () => window.clearInterval(intervalId);
  }, [isOpen, tapPhase, tapEndTimeMs, submitTapResult]);

  if (!isOpen) return null;

  const handleBuyTickets = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setBuyingTickets(true);
    setErrorMsg(null);
    try {
      const res = await api.buyRaffleTickets(ticketCount);
      onUserUpdated(res.user);
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              raffle: {
                ...prev.raffle,
                activeRound: res.activeRound,
              },
            }
          : prev
      );
      playRewardChime();
      onNotify?.(
        'success',
        L(
          `${res.countBought}টি র‍্যাফেল টিকিট কেনা সফল হয়েছে! (${res.totalCost} কয়েন)`,
          `Purchased ${res.countBought} raffle ticket(s)! (${res.totalCost} coins)`,
          `${res.countBought} रैफ़ल टिकट खरीदे गए! (${res.totalCost} कॉइन्स)`
        )
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : L('টিকিট কেনা যায়নি।', 'Failed to buy tickets.', 'टिकट नहीं खरीदा जा सका।');
      setErrorMsg(msg);
      onNotify?.('error', msg);
    } finally {
      setBuyingTickets(false);
    }
  };

  const handleAnswerQuiz = async (selectedIndex: number) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!quizState?.question || answeringQuiz || quizFeedback) return;

    const currentQ = quizState.question;
    setAnsweringQuiz(true);
    setErrorMsg(null);
    try {
      const res = await api.answerQuiz(currentQ.id, selectedIndex);
      onUserUpdated(res.user);
      setQuizState(res.quiz);
      setQuizFeedback({
        selectedIndex,
        correctIndex: res.correctIndex,
        correct: res.correct,
        coinsAwarded: res.coinsAwarded,
        questionBn: currentQ.questionBn,
        optionsBn: currentQ.optionsBn,
      });
      if (res.correct && res.coinsAwarded > 0) {
        playRewardChime();
        onNotify?.(
          'success',
          L(
            `সঠিক উত্তর! +${res.coinsAwarded} কয়েন পেয়েছেন।`,
            `Correct answer! You won +${res.coinsAwarded} coins.`,
            `सही जवाब! आपको +${res.coinsAwarded} कॉइन्स मिले।`
          )
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : L('উত্তর জমা দেওয়া যায়নি।', 'Could not submit answer.', 'उत्तर सबमिट नहीं हो सका।')
      );
    } finally {
      setAnsweringQuiz(false);
    }
  };

  const handleStartTapGame = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setErrorMsg(null);
    setTapLastResult(null);
    try {
      const res = await api.startTapGame();
      tapClaimedRef.current = false;
      setTapSessionId(res.sessionId);
      setTapCount(0);
      setTapSecondsLeft(res.durationSeconds);
      // Add small 250ms buffer beyond 10s so server >= 8500ms check always passes reliably
      setTapEndTimeMs(Date.now() + res.durationSeconds * 1000 + 250);
      setTapPhase('playing');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : L('ট্যাপ গেম শুরু করা যায়নি।', 'Could not start tap game.', 'टैप गेम शुरू नहीं हो सका।')
      );
    }
  };

  const handleMinerTap = () => {
    if (tapPhase !== 'playing') return;
    setTapCount((prev) => {
      const next = Math.min(120, prev + 1);
      playTapTick(next);
      return next;
    });
    setTapBurstScale(true);
    if (tapBurstTimerRef.current) {
      window.clearTimeout(tapBurstTimerRef.current);
    }
    tapBurstTimerRef.current = window.setTimeout(() => {
      tapBurstTimerRef.current = null;
      setTapBurstScale(false);
    }, 75);
  };

  const raffle = overview?.raffle;
  const tapInfo = overview?.tapGame;
  const tapRemainingMs = tapInfo && tapInfo.nextPlayAt > 0 ? Math.max(0, tapInfo.nextPlayAt - nowMs) : 0;
  const tapReady = tapRemainingMs <= 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-sm overflow-y-auto"
      onClick={() => tapPhase !== 'playing' && tapPhase !== 'claiming' && onClose()}
    >
      <div
        className="game-panel relative w-full max-w-lg overflow-hidden p-4 sm:p-5 text-[#F8FAFC] my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#F59E0B]/20 border border-[#F59E0B]/50 flex items-center justify-center text-[#FBBF24] shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-base sm:text-lg font-extrabold text-white">
                {L('মাইনিং আর্কেড ও জ্যাকপট', 'Mining Arcade & Jackpot', 'माइनिंग आर्केड और जैकपॉट')}
              </h3>
              <p className="text-xs text-[#94A3B8]">
                {L(
                  'লটারি, ডেইলি কুইজ ও ১০ সেকেন্ড ট্যাপ চ্যালেঞ্জ',
                  'Raffle, Daily Quiz & 10-Second Tap Challenge',
                  'लॉटरी, डेली क्विज़ और 10-सेकंड टैप चैलेंज'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={tapPhase === 'playing' || tapPhase === 'claiming'}
            onClick={onClose}
            aria-label={t('btn_close')}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#334155] bg-[#1E293B] text-[#CBD5E1] hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-3 gap-2 p-1.5 game-subpanel mb-4">
          <button
            type="button"
            disabled={tapPhase === 'playing' || tapPhase === 'claiming'}
            onClick={() => {
              setErrorMsg(null);
              setActiveTab('raffle');
            }}
            className={`game-btn h-10 px-2 text-xs ${
              activeTab === 'raffle' ? 'game-btn-gold' : 'game-btn-slate'
            }`}
          >
            <Ticket className="w-3.5 h-3.5" />
            <span>{L('র‍্যাফেল ড্র', 'Raffle Draw', 'रैफ़ल ड्रॉ')}</span>
          </button>
          <button
            type="button"
            disabled={tapPhase === 'playing' || tapPhase === 'claiming'}
            onClick={() => {
              setErrorMsg(null);
              setActiveTab('quiz');
            }}
            className={`game-btn h-10 px-2 text-xs ${
              activeTab === 'quiz' ? 'game-btn-blue' : 'game-btn-slate'
            }`}
          >
            <Brain className="w-3.5 h-3.5" />
            <span>{L('ডেইলি কুইজ', 'Daily Quiz', 'डेली क्विज़')}</span>
          </button>
          <button
            type="button"
            disabled={tapPhase === 'playing' || tapPhase === 'claiming'}
            onClick={() => {
              setErrorMsg(null);
              setActiveTab('tap');
            }}
            className={`game-btn h-10 px-2 text-xs ${
              activeTab === 'tap' ? 'game-btn-green' : 'game-btn-slate'
            }`}
          >
            <Hammer className="w-3.5 h-3.5" />
            <span>{L('ট্যাপ মাইনার', 'Tap Miner', 'टैप माइनर')}</span>
          </button>
        </div>

        {errorMsg && (
          <div className="mb-3 rounded-xl border-2 border-[#EF4444] bg-[#4C1118] px-3.5 py-2.5 text-xs font-bold text-red-100">
            {errorMsg}
          </div>
        )}

        {loading && !overview ? (
          <div className="h-56 rounded-xl bg-[#111A2E] animate-pulse" />
        ) : !overview ? (
          <div className="game-subpanel p-6 text-center space-y-3">
            <p className="text-xs text-[#CBD5E1]">
              {L(
                'গেম ডেটা লোড করা যায়নি। ইন্টারনেট বা সার্ভার সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।',
                'Could not load game data. Please check your connection and try again.',
                'गेम डेटा लोड नहीं हो सका। कृपया कनेक्शन जांचें और फिर प्रयास करें।'
              )}
            </p>
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="game-btn game-btn-blue h-10 px-4 text-xs font-bold"
            >
              {L('আবার চেষ্টা করুন', 'Try Again', 'पुनः प्रयास करें')}
            </button>
          </div>
        ) : (
          <>
            {/* TAB 1: Coin Raffle Jackpot */}
            {activeTab === 'raffle' && raffle && (
              <div className="space-y-4">
                {!raffle.enabled ? (
                  <div className="game-subpanel p-6 text-center text-xs font-bold text-[#CBD5E1]">
                    {L(
                      'র‍্যাফেল জ্যাকপট ড্র বর্তমানে বন্ধ রয়েছে।',
                      'Raffle Jackpot draw is currently paused.',
                      'रैफ़ल जैकपॉट ड्रॉ अभी बंद है।'
                    )}
                  </div>
                ) : (
                  <>
                    <div className="rounded-2xl bg-gradient-to-br from-[#2B1F09] via-[#1C2336] to-[#111A2E] border-2 border-[#F59E0B]/55 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-[#FDE68A]">
                            {raffle.activeRound.title}
                          </p>
                          <p className="text-[11px] text-[#CBD5E1]">
                            {L(
                              'অ্যাডমিন ড্র করলে বিজয়ী সরাসরি জ্যাকপট কয়েন পাবেন',
                              'Winner receives the full jackpot coins when drawn by admin',
                              'एडमिन ड्रॉ करने पर विजेता को सीधे जैकपॉट कॉइन्स मिलेंगे'
                            )}
                          </p>
                        </div>
                        <Crown className="w-6 h-6 text-[#FBBF24] shrink-0" />
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-xl bg-[#0D1526] border border-[#2B3E66] p-2.5">
                          <p className="text-[11px] text-[#94A3B8] font-semibold">
                            {L('জ্যাকপট পুল', 'Jackpot Pool', 'जैकपॉट पूल')}
                          </p>
                          <p className="text-lg font-extrabold text-[#FBBF24] font-mono-num">
                            {raffle.activeRound.jackpot_pool}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#0D1526] border border-[#2B3E66] p-2.5">
                          <p className="text-[11px] text-[#94A3B8] font-semibold">
                            {L('মোট টিকিট', 'Total Tickets', 'कुल टिकट')}
                          </p>
                          <p className="text-lg font-extrabold text-white font-mono-num">
                            {raffle.activeRound.total_tickets}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#0D1526] border border-[#2B3E66] p-2.5">
                          <p className="text-[11px] text-[#94A3B8] font-semibold">
                            {L('আপনার সুযোগ', 'Win Chance', 'जीतने की संभावना')}
                          </p>
                          <p className="text-lg font-extrabold text-[#4ADE80] font-mono-num">
                            {raffle.activeRound.my_chance_pct}%
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs font-mono-num text-[#CBD5E1] pt-1">
                        <span>
                          {L('আপনার টিকিট:', 'Your tickets:', 'आपके टिकट:')}{' '}
                          <strong className="text-white">
                            {raffle.activeRound.my_tickets}/{raffle.maxTicketsPerUser}
                          </strong>
                        </span>
                        <span>
                          {L('প্রতি টিকিট:', 'Per ticket:', 'प्रति टिकट:')}{' '}
                          <strong className="text-[#FBBF24]">
                            {raffle.activeRound.ticket_cost} {t('coins_unit')}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <form onSubmit={handleBuyTickets} className="game-subpanel p-4 space-y-3">
                      <div className="flex items-center justify-between text-xs font-bold text-[#E2E8F0]">
                        <span>
                          {L(
                            'কয়টি টিকিট কিনবেন?',
                            'How many tickets to buy?',
                            'कितने टिकट खरीदें?'
                          )}
                        </span>
                        <span className="font-mono-num text-[#FBBF24]">
                          {L('মোট খরচ:', 'Total cost:', 'कुल खर्च:')}{' '}
                          {ticketCount * raffle.activeRound.ticket_cost} {t('coins_unit')}
                        </span>
                      </div>

                      <div className="grid grid-cols-4 gap-2">
                        {[1, 3, 5, 10].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() =>
                              setTicketCount(Math.min(raffle.maxTicketsPerUser, preset))
                            }
                            className={`game-btn h-9 text-xs font-mono-num ${
                              ticketCount === preset ? 'game-btn-gold' : 'game-btn-slate'
                            }`}
                          >
                            {preset} {L('টি', 'x', 'टिकट')}
                          </button>
                        ))}
                      </div>

                      <div className="flex gap-2">
                        <input
                          type="number"
                          min={1}
                          max={raffle.maxTicketsPerUser}
                          value={ticketCount}
                          onChange={(e) =>
                            setTicketCount(
                              Math.max(
                                1,
                                Math.min(raffle.maxTicketsPerUser, Number(e.target.value) || 1)
                              )
                            )
                          }
                          className="game-input w-24 h-11 px-3 text-sm font-mono-num text-center"
                        />
                        <button
                          type="submit"
                          disabled={buyingTickets}
                          className="game-btn game-btn-gold flex-1 h-11 text-xs sm:text-sm font-extrabold"
                        >
                          <Ticket className="w-4 h-4" />
                          <span>
                            {buyingTickets
                              ? L('কেনা হচ্ছে...', 'Buying...', 'खरीद रहे हैं...')
                              : user
                              ? L(
                                  `টিকিট কিনুন (${ticketCount * raffle.activeRound.ticket_cost} কয়েন)`,
                                  `Buy Tickets (${ticketCount * raffle.activeRound.ticket_cost} coins)`,
                                  `टिकट खरीदें (${ticketCount * raffle.activeRound.ticket_cost} कॉइन्स)`
                                )
                              : L('কিনতে লগইন করুন', 'Login to Buy', 'खरीदने के लिए लॉगिन करें')}
                          </span>
                        </button>
                      </div>
                    </form>

                    {raffle.recentWinners.length > 0 && (
                      <div className="game-subpanel p-3.5 space-y-2">
                        <p className="text-xs font-extrabold text-[#4ADE80] flex items-center gap-1.5">
                          <Trophy className="w-3.5 h-3.5 text-[#FBBF24]" />
                          {L('সাম্প্রতিক র‍্যাফেল বিজয়ী', 'Recent Raffle Winners', 'हाल के रैफ़ल विजेता')}
                        </p>
                        <div className="divide-y divide-[#253659]">
                          {raffle.recentWinners.map((win) => (
                            <div
                              key={win.id}
                              className="py-1.5 flex items-center justify-between text-xs"
                            >
                              <span className="text-white font-semibold truncate">
                                {win.title} · {win.winner_name} ({win.winner_uid})
                              </span>
                              <span className="font-mono-num font-extrabold text-[#FBBF24] shrink-0">
                                +{win.winner_prize}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* TAB 2: Daily Knowledge Quiz */}
            {activeTab === 'quiz' && quizState && (
              <div className="space-y-4">
                <div className="game-subpanel p-3.5 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 font-bold text-white">
                    <Brain className="w-4 h-4 text-[#38BDF8]" />
                    <span>
                      {L('আজকের কুইজ:', "Today's Quiz:", 'आज का क्विज़:')}{' '}
                      <strong className="font-mono-num text-[#4ADE80]">
                        {quizState.answeredToday}/{quizState.dailyLimit}
                      </strong>
                    </span>
                  </div>
                  <span className="font-mono-num font-extrabold text-[#FBBF24]">
                    {L(
                      `প্রতি সঠিক উত্তর +${quizState.rewardCoins} কয়েন`,
                      `+${quizState.rewardCoins} coins / correct`,
                      `प्रति सही उत्तर +${quizState.rewardCoins} कॉइन्स`
                    )}
                  </span>
                </div>

                {!quizState.enabled ? (
                  <div className="game-subpanel p-6 text-center text-xs font-bold text-[#CBD5E1]">
                    {L(
                      'ডেইলি কুইজ বর্তমানে বন্ধ রয়েছে।',
                      'Daily Quiz is currently disabled.',
                      'डेली क्विज़ अभी बंद है।'
                    )}
                  </div>
                ) : quizFeedback ? (
                  <div className="game-subpanel p-4 space-y-3 border border-[#38BDF8]/40">
                    <div
                      className={`rounded-xl px-3.5 py-2.5 text-xs font-extrabold flex items-center gap-2 ${
                        quizFeedback.correct
                          ? 'bg-[#0F4A28] border border-[#22C55E] text-[#DCFCE7]'
                          : 'bg-[#4C1118] border border-[#EF4444] text-red-100'
                      }`}
                    >
                      {quizFeedback.correct ? (
                        <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-[#F87171] shrink-0" />
                      )}
                      <span>
                        {quizFeedback.correct
                          ? L(
                              `সঠিক উত্তর! +${quizFeedback.coinsAwarded} কয়েন জিতেছেন!`,
                              `Correct answer! Won +${quizFeedback.coinsAwarded} coins!`,
                              `सही जवाब! +${quizFeedback.coinsAwarded} कॉइन्स जीते!`
                            )
                          : L(
                              `ভুল উত্তর! সঠিক উত্তর: "${quizFeedback.optionsBn[quizFeedback.correctIndex]}"`,
                              `Wrong answer! Correct: "${quizFeedback.optionsBn[quizFeedback.correctIndex]}"`,
                              `गलत जवाब! सही उत्तर: "${quizFeedback.optionsBn[quizFeedback.correctIndex]}"`
                            )}
                      </span>
                    </div>

                    <p className="text-sm font-extrabold text-white leading-snug">
                      {quizFeedback.questionBn}
                    </p>

                    <div className="grid grid-cols-1 gap-2">
                      {quizFeedback.optionsBn.map((opt, idx) => {
                        const isCorrectOpt = idx === quizFeedback.correctIndex;
                        const isPickedWrong =
                          idx === quizFeedback.selectedIndex && !quizFeedback.correct;
                        return (
                          <div
                            key={opt}
                            className={`rounded-xl border-2 px-3.5 py-2.5 text-xs font-bold ${
                              isCorrectOpt
                                ? 'border-[#22C55E] bg-[#0F3F23] text-white'
                                : isPickedWrong
                                ? 'border-[#EF4444] bg-[#4C1118] text-red-100'
                                : 'border-[#253659] bg-[#0D1526] text-[#94A3B8]'
                            }`}
                          >
                            {opt}
                          </div>
                        );
                      })}
                    </div>

                    {quizState.question ? (
                      <button
                        type="button"
                        onClick={() => setQuizFeedback(null)}
                        className="game-btn game-btn-blue w-full h-11 text-xs sm:text-sm"
                      >
                        {L(
                          `পরবর্তী প্রশ্ন খেলুন (${quizState.answeredToday}/${quizState.dailyLimit})`,
                          `Next Question (${quizState.answeredToday}/${quizState.dailyLimit})`,
                          `अगला प्रश्न खेलें (${quizState.answeredToday}/${quizState.dailyLimit})`
                        )}
                      </button>
                    ) : (
                      <div className="rounded-xl bg-[#0D1526] border border-[#2B3E66] p-3 text-center text-xs font-bold text-[#FBBF24]">
                        {L(
                          `আজকের সব ${quizState.dailyLimit}টি কুইজ সম্পন্ন হয়েছে! আগামীকাল আবার আসুন।`,
                          `All ${quizState.dailyLimit} quizzes completed today! Come back tomorrow.`,
                          `आज के सभी ${quizState.dailyLimit} क्विज़ पूरे हो गए! कल फिर आएं।`
                        )}
                      </div>
                    )}
                  </div>
                ) : quizState.question ? (
                  <div className="game-subpanel p-4 space-y-3 border border-[#38BDF8]/40">
                    <p className="text-sm sm:text-base font-extrabold text-white leading-snug">
                      {quizState.question.questionBn}
                    </p>
                    <div className="grid grid-cols-1 gap-2.5">
                      {quizState.question.optionsBn.map((opt, idx) => (
                        <button
                          key={opt}
                          type="button"
                          disabled={answeringQuiz}
                          onClick={() => void handleAnswerQuiz(idx)}
                          className="game-btn game-btn-slate justify-start text-left px-4 py-3 text-xs sm:text-sm font-bold hover:border-[#38BDF8]"
                        >
                          <span className="w-6 h-6 rounded-lg bg-[#0D1526] border border-[#3B5284] text-[#FBBF24] font-mono-num inline-flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span>{opt}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="game-subpanel p-6 text-center space-y-2">
                    <CheckCircle2 className="w-8 h-8 text-[#4ADE80] mx-auto" />
                    <p className="text-sm font-extrabold text-white">
                      {L('আজকের কুইজ সম্পন্ন!', "Today's Quiz Completed!", 'आज का क्विज़ पूरा हुआ!')}
                    </p>
                    <p className="text-xs text-[#CBD5E1]">
                      {L(
                        `আজ আপনি সব ${quizState.dailyLimit}টি কুইজে অংশ নিয়েছেন। আগামীকাল আবার নতুন কুইজ পাবেন।`,
                        `You completed all ${quizState.dailyLimit} quizzes today. New questions arrive tomorrow.`,
                        `आज आपने सभी ${quizState.dailyLimit} क्विज़ पूरे कर लिए हैं। कल नए प्रश्न मिलेंगे।`
                      )}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: Fast Tap Miner Mini-Game */}
            {activeTab === 'tap' && tapInfo && (
              <div className="space-y-4">
                {!tapInfo.enabled ? (
                  <div className="game-subpanel p-6 text-center text-xs font-bold text-[#CBD5E1]">
                    {L(
                      'ট্যাপ মাইনিং চ্যালেঞ্জ বর্তমানে বন্ধ রয়েছে।',
                      'Tap Miner challenge is currently paused.',
                      'टैप माइनर चैलेंज अभी बंद है।'
                    )}
                  </div>
                ) : (
                  <>
                    <div className="game-subpanel p-3.5 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 font-bold text-white">
                        <Flame className="w-4 h-4 text-[#FBBF24]" />
                        <span>
                          {L(
                            '১০ সেকেন্ডে সর্বোচ্চ ৫০+ ট্যাপ করুন',
                            'Tap 50+ times in 10 seconds',
                            '10 सेकंड में 50+ बार टैप करें'
                          )}
                        </span>
                      </div>
                      <span className="font-mono-num font-extrabold text-[#4ADE80]">
                        {L(
                          `সর্বোচ্চ +${tapInfo.maxCoins} কয়েন`,
                          `Up to +${tapInfo.maxCoins} coins`,
                          `अधिकतम +${tapInfo.maxCoins} कॉइन्स`
                        )}
                      </span>
                    </div>

                    {tapPhase === 'idle' && (
                      <div className="game-subpanel p-5 text-center space-y-4">
                        <div className="w-16 h-16 rounded-2xl bg-[#103825] border-2 border-[#22C55E] flex items-center justify-center mx-auto text-[#4ADE80]">
                          <Hammer className="w-8 h-8" />
                        </div>
                        <div>
                          <h4 className="text-base font-extrabold text-white">
                            {L('ফাস্ট ট্যাপ গোল্ড মাইনিং', 'Fast Tap Gold Mining', 'फास्ट टैप गोल्ड माइनिंग')}
                          </h4>
                          <p className="text-xs text-[#CBD5E1] mt-1 leading-relaxed">
                            {L(
                              'শুরু বাটনে চাপার পর ১০ সেকেন্ডের মধ্যে কয়েনে যত দ্রুত সম্ভব ট্যাপ করুন। অন্তত ৫টি ট্যাপ করলে কয়েন বোনাস পাবেন!',
                              'Tap the coin as fast as you can for 10 seconds after starting. Reach at least 5 taps to earn bonus coins!',
                              'शुरू करने के बाद 10 सेकंड तक कॉइन पर तेज़ी से टैप करें। कम से कम 5 टैप करने पर बोनस कॉइन्स मिलेंगे!'
                            )}
                          </p>
                        </div>

                        {user && !tapReady ? (
                          <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0D1526] border border-[#2B3E66] text-xs font-bold text-[#93C5FD] font-mono-num">
                            <Clock className="w-4 h-4" />
                            {L('পরবর্তী চ্যালেঞ্জ:', 'Next challenge:', 'अगला चैलेंज:')}{' '}
                            {formatCountdown(tapRemainingMs)}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleStartTapGame()}
                            className="game-btn game-btn-green w-full h-12 text-sm font-extrabold"
                          >
                            <Hammer className="w-4 h-4" />
                            <span>
                              {user
                                ? L(
                                    '১০ সেকেন্ড চ্যালেঞ্জ শুরু করুন',
                                    'Start 10s Tap Challenge',
                                    '10 सेकंड चैलेंज शुरू करें'
                                  )
                                : L('খেলতে লগইন করুন', 'Login to Play', 'खेलने के लिए लॉगिन करें')}
                            </span>
                          </button>
                        )}
                      </div>
                    )}

                    {(tapPhase === 'playing' || tapPhase === 'claiming') && (
                      <div className="game-subpanel p-5 text-center space-y-4 border-2 border-[#22C55E]/60">
                        <div className="flex items-center justify-between text-xs font-mono-num font-extrabold">
                          <span className="text-[#FBBF24] text-base">
                            {L('ট্যাপ:', 'Taps:', 'टैप:')} {tapCount}
                          </span>
                          <span className="px-3 py-1 rounded-lg bg-[#0D1526] border border-[#2B3E66] text-[#38BDF8] text-base">
                            {tapSecondsLeft}s {L('বাকি', 'left', 'बाकी')}
                          </span>
                        </div>

                        <div className="h-2.5 rounded-full bg-[#090F1D] border border-[#2B3E66] overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#22C55E] to-[#FBBF24] transition-all duration-150"
                            style={{ width: `${Math.min(100, Math.round((tapCount / 50) * 100))}%` }}
                          />
                        </div>

                        <button
                          type="button"
                          disabled={tapPhase === 'claiming'}
                          onPointerDown={(e) => {
                            e.preventDefault();
                            handleMinerTap();
                          }}
                          onKeyDown={(e) => {
                            if (e.key === ' ' || e.key === 'Enter') {
                              e.preventDefault();
                              handleMinerTap();
                            }
                          }}
                          style={{
                            transform: tapBurstScale ? 'scale(0.94)' : 'scale(1)',
                          }}
                          className="mx-auto w-36 h-36 rounded-full bg-gradient-to-b from-[#FBBF24] to-[#D97706] border-4 border-[#FEF3C7] shadow-[0_8px_0_#92400E] flex flex-col items-center justify-center text-[#0F172A] font-extrabold select-none transition-transform duration-75 cursor-pointer"
                        >
                          <Coins className="w-10 h-10 mb-1" />
                          <span className="text-sm">
                            {tapPhase === 'claiming'
                              ? L('হিসাব হচ্ছে...', 'Calculating...', 'गणना हो रही है...')
                              : L('ট্যাপ করুন!', 'TAP NOW!', 'टैप करें!')}
                          </span>
                        </button>
                      </div>
                    )}

                    {tapPhase === 'result' && tapLastResult && (
                      <div className="game-subpanel p-5 text-center space-y-3 border-2 border-[#F59E0B]/60">
                        <Trophy className="w-10 h-10 text-[#FBBF24] mx-auto" />
                        <p className="text-base font-extrabold text-white">
                          {L('চ্যালেঞ্জ সম্পন্ন!', 'Challenge Completed!', 'चैलेंज पूरा हुआ!')}
                        </p>
                        <p className="text-sm font-bold text-[#4ADE80] font-mono-num">
                          {L(
                            `মোট ${tapLastResult.taps} ট্যাপ → +${tapLastResult.coinsAwarded} কয়েন অর্জিত`,
                            `Total ${tapLastResult.taps} taps → +${tapLastResult.coinsAwarded} coins earned`,
                            `कुल ${tapLastResult.taps} टैप → +${tapLastResult.coinsAwarded} कॉइन्स कमाए`
                          )}
                        </p>
                        <button
                          type="button"
                          onClick={onClose}
                          className="game-btn game-btn-gold w-full h-11 text-xs sm:text-sm"
                        >
                          {L('ঠিক আছে', 'OK', 'ठीक है')}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
