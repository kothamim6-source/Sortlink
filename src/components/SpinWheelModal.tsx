import {Coins, Sparkles, Ticket, X} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {api} from '../api';
import {useLanguage} from '../i18n';
import type {UserProfile} from '../types';

const SPIN_PRIZES = [5, 10, 15, 25, 40, 60, 100, 200] as const;

const SLICE_COLORS = [
  '#D97706', // 5 - amber
  '#2563EB', // 10 - royal blue
  '#059669', // 15 - emerald
  '#7C3AED', // 25 - violet
  '#DC2626', // 40 - crimson
  '#0284C7', // 60 - sky
  '#EA580C', // 100 - orange
  '#CA8A04', // 200 - gold jackpot
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeSlice(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return [
    'M',
    cx,
    cy,
    'L',
    start.x.toFixed(2),
    start.y.toFixed(2),
    'A',
    r,
    r,
    0,
    largeArc,
    0,
    end.x.toFixed(2),
    end.y.toFixed(2),
    'Z',
  ].join(' ');
}

function playWinChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.08;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.11, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  } catch {
    // ignore audio block
  }
}

export function SpinWheelModal({
  open,
  onClose,
  user,
  adsPerTicket,
  onSpinComplete,
}: {
  open: boolean;
  onClose: () => void;
  user: UserProfile;
  adsPerTicket: number;
  onSpinComplete: (updatedUser: UserProfile, prizeCoins: number) => void;
}) {
  const {L, t} = useLanguage();
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [lastWinCoins, setLastWinCoins] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      setErrorMsg('');
      setLastWinCoins(null);
    }
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [open]);

  if (!open) return null;

  const tickets = user.spin_tickets ?? 0;
  const progress = user.spin_ads_progress ?? 0;
  const target = Math.max(1, adsPerTicket || 10);
  const progressPct = Math.min(100, Math.round((progress / target) * 100));

  const handleSpin = async () => {
    if (spinning || tickets < 1) return;
    setErrorMsg('');
    setLastWinCoins(null);
    setSpinning(true);

    try {
      const res = await api.spinWheel();
      const segIdx = Math.max(0, Math.min(SPIN_PRIZES.length - 1, res.segmentIndex));
      const wedgeCenter = segIdx * 45 + 22.5;
      const desiredMod = (360 - wedgeCenter + 360) % 360;
      const currentMod = ((rotation % 360) + 360) % 360;
      const delta = (desiredMod - currentMod + 360) % 360;
      const nextRotation = rotation + 6 * 360 + delta;

      setRotation(nextRotation);

      timerRef.current = window.setTimeout(() => {
        setSpinning(false);
        setLastWinCoins(res.prizeCoins);
        playWinChime();
        onSpinComplete(res.user, res.prizeCoins);
      }, 3900);
    } catch (err) {
      setSpinning(false);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : L('স্পিন করতে সমস্যা হয়েছে', 'Failed to spin the wheel.', 'स्पिन करने में समस्या हुई।')
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={() => !spinning && onClose()}
    >
      <div
        className="game-panel relative w-full max-w-md overflow-hidden p-5 text-[#F8FAFC]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#F59E0B]/45 bg-[#F59E0B]/20 text-[#FCD34D]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-extrabold text-white">
                {L('লাকি স্পিন হুইল', 'Lucky Spin Wheel', 'लकी स्पिन व्हील')}
              </h3>
              <p className="text-xs text-[#94A3B8]">
                {L(
                  'হুইল ঘোরান, ২০০ কয়েন পর্যন্ত জিতুন!',
                  'Spin the wheel & win up to 200 coins!',
                  'व्हील घुमाएं और 200 कॉइन्स तक जीतें!'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={spinning}
            onClick={onClose}
            aria-label={t('btn_close')}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#334155] bg-[#1E293B] text-[#CBD5E1] hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Ticket & Progress Bar */}
        <div className="game-subpanel mb-4 flex items-center justify-between gap-3 p-3">
          <div className="flex items-center gap-2">
            <Ticket className="h-4 w-4 text-[#FCD34D]" />
            <span className="text-xs font-semibold text-[#CBD5E1]">
              {L('স্পিন টিকিট:', 'Spin Tickets:', 'स्पिन टिकट:')}
            </span>
            <span className="font-mono text-base font-extrabold text-[#FCD34D]">{tickets}</span>
          </div>
          <div className="flex-1 max-w-[175px]">
            <div className="mb-1 flex items-center justify-between text-[10px] font-semibold text-[#94A3B8]">
              <span>{L('পরবর্তী টিকিট', 'Next ticket', 'अगला टिकट')}</span>
              <span className="font-mono text-[#38BDF8]">
                {progress}/{target} {L('এড', 'ads', 'विज्ञापन')}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#090D16] ring-1 ring-[#334155]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#38BDF8] to-[#34D399] transition-all duration-300"
                style={{width: `${progressPct}%`}}
              />
            </div>
          </div>
        </div>

        {/* Wheel Stage */}
        <div className="relative mx-auto my-2 flex h-[270px] w-[270px] items-center justify-center">
          {/* Top Pointer */}
          <div className="absolute -top-2.5 left-1/2 z-20 -translate-x-1/2 drop-shadow-[0_4px_8px_rgba(0,0,0,0.8)]">
            <svg width="28" height="28" viewBox="0 0 28 28">
              <polygon
                points="14,26 2,4 26,4"
                fill="#FCD34D"
                stroke="#0F172A"
                strokeWidth="2.5"
              />
            </svg>
          </div>

          {/* Rotating Wheel */}
          <div
            className="h-[256px] w-[256px] rounded-full shadow-[0_0_35px_rgba(245,158,11,0.28)]"
            style={{
              transform: `rotate(${rotation}deg)`,
              transition: spinning ? 'transform 3.85s cubic-bezier(0.14, 0.86, 0.24, 1)' : 'none',
            }}
          >
            <svg viewBox="0 0 260 260" className="h-full w-full">
              <circle cx="130" cy="130" r="126" fill="#0F172A" stroke="#F59E0B" strokeWidth="5" />
              {SPIN_PRIZES.map((prize, idx) => {
                const startAngle = idx * 45;
                const endAngle = startAngle + 45;
                const midAngle = startAngle + 22.5;
                const textPos = polarToCartesian(130, 130, 82, midAngle);
                return (
                  <g key={prize}>
                    <path
                      d={describeSlice(130, 130, 120, startAngle, endAngle)}
                      fill={SLICE_COLORS[idx]}
                      stroke="#0E1628"
                      strokeWidth="2"
                    />
                    <text
                      x={textPos.x}
                      y={textPos.y}
                      fill="#FFFFFF"
                      fontSize="15"
                      fontWeight="800"
                      fontFamily="JetBrains Mono, monospace"
                      textAnchor="middle"
                      dominantBaseline="central"
                      transform={`rotate(${midAngle}, ${textPos.x}, ${textPos.y})`}
                    >
                      {prize}
                    </text>
                  </g>
                );
              })}
              {/* Center hub */}
              <circle cx="130" cy="130" r="24" fill="#162138" stroke="#FCD34D" strokeWidth="4" />
              <circle cx="130" cy="130" r="9" fill="#F59E0B" />
            </svg>
          </div>
        </div>

        {/* Result Banner or Error */}
        {lastWinCoins !== null && (
          <div className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-[#10B981]/50 bg-[#064E3B]/75 px-4 py-2.5 text-sm font-extrabold text-[#6EE7B7]">
            <Coins className="h-4 w-4 shrink-0 text-[#FCD34D]" />
            <span>
              {L(
                `অভিনন্দন! +${lastWinCoins} কয়েন জিতেছেন!`,
                `Congrats! You won +${lastWinCoins} coins!`,
                `बधाई हो! आपने +${lastWinCoins} कॉइन्स जीते!`
              )}
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="mt-3 rounded-xl border border-[#EF4444]/40 bg-[#450A0A]/75 px-3 py-2 text-center text-xs font-semibold text-[#FCA5A5]">
            {errorMsg}
          </div>
        )}

        <div className="mt-4">
          <button
            type="button"
            disabled={spinning || tickets < 1}
            onClick={handleSpin}
            className="game-btn game-btn-gold flex w-full items-center justify-center gap-2 py-3 text-sm font-extrabold text-[#0F172A] disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {spinning
                ? L('হুইল ঘুরছে...', 'Spinning...', 'व्हील घूम रहा है...')
                : tickets < 1
                ? L(
                    `টিকিট নেই (${target - progress}টি এড দেখুন)`,
                    `No tickets (Watch ${target - progress} ads)`,
                    `टिकट नहीं (${target - progress} विज्ञापन देखें)`
                  )
                : L('স্পিন ঘোরান (১ টিকিট)', 'Spin Now (1 Ticket)', 'स्पिन करें (1 टिकट)')}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
