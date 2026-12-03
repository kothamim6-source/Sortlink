import React from 'react';
import { useLanguage } from '../i18n';

export interface AvatarOption {
  id: string;
  labelBn: string;
  labelEn: string;
  labelHi: string;
  accent: string;
  bg: string;
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  { id: 'cyber_miner', labelBn: 'সাইবার মাইনার', labelEn: 'Cyber Miner', labelHi: 'साइबर माइनर', accent: '#38BDF8', bg: '#0C2B48' },
  { id: 'gold_crown', labelBn: 'গোল্ড কিং', labelEn: 'Gold King', labelHi: 'गोल्ड किंग', accent: '#FBBF24', bg: '#3B2806' },
  { id: 'robo_bot', labelBn: 'রোবো বট', labelEn: 'Robo Bot', labelHi: 'रोबो बॉट', accent: '#4ADE80', bg: '#0F3825' },
  { id: 'diamond_ace', labelBn: 'ডায়মন্ড এস', labelEn: 'Diamond Ace', labelHi: 'डायमंड ऐस', accent: '#67E8F9', bg: '#0F3246' },
  { id: 'rocket_pilot', labelBn: 'রকেট পাইলট', labelEn: 'Rocket Pilot', labelHi: 'रॉकेट पायलट', accent: '#FB923C', bg: '#3C1B09' },
  { id: 'phoenix_wing', labelBn: 'ফিনিক্স স্টার', labelEn: 'Phoenix Star', labelHi: 'फ़ीनिक्स स्टार', accent: '#F87171', bg: '#45121B' },
  { id: 'emerald_shield', labelBn: 'শিল্ড গার্ড', labelEn: 'Shield Guard', labelHi: 'शील्ड गार्ड', accent: '#34D399', bg: '#0B3629' },
  { id: 'thunder_bolt', labelBn: 'থান্ডার বোল্ট', labelEn: 'Thunder Bolt', labelHi: 'थंडर बोल्ट', accent: '#FACC15', bg: '#332C08' },
];

interface GamingAvatarProps {
  avatarId?: string;
  vipTier?: 'bronze' | 'silver' | 'gold';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

function AvatarEmblem({ id, accent }: { id: string; accent: string }) {
  switch (id) {
    case 'gold_crown':
      return (
        <svg viewBox="0 0 36 36" fill="none" className="w-full h-full" aria-hidden="true">
          <path
            d="M6 25L4 12L12.5 17.5L18 8L23.5 17.5L32 12L30 25H6Z"
            fill={accent}
            stroke="#0F172A"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="6" y="26.5" width="24" height="4" rx="1.5" fill="#FDE68A" stroke="#0F172A" strokeWidth="1.6" />
          <circle cx="18" cy="18.5" r="2.2" fill="#EF4444" />
        </svg>
      );
    case 'robo_bot':
      return (
        <svg viewBox="0 0 36 36" fill="none" className="w-full h-full" aria-hidden="true">
          <line x1="18" y1="4.5" x2="18" y2="9" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="18" cy="4.5" r="2.2" fill="#FBBF24" />
          <rect x="7" y="9" width="22" height="19" rx="5" fill="#E2E8F0" stroke="#0F172A" strokeWidth="2" />
          <rect x="10.5" y="13.5" width="15" height="7" rx="2.5" fill="#0F172A" />
          <circle cx="14.5" cy="17" r="2" fill={accent} />
          <circle cx="21.5" cy="17" r="2" fill={accent} />
          <line x1="13.5" y1="24" x2="22.5" y2="24" stroke="#475569" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'diamond_ace':
      return (
        <svg viewBox="0 0 36 36" fill="none" className="w-full h-full" aria-hidden="true">
          <polygon
            points="10,8 26,8 32,16 18,31 4,16"
            fill={accent}
            stroke="#0F172A"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <polygon points="10,8 26,8 22,16 14,16" fill="#E0F2FE" opacity="0.85" />
          <polygon points="14,16 22,16 18,31" fill="#0284C7" opacity="0.55" />
          <line x1="4" y1="16" x2="32" y2="16" stroke="#0F172A" strokeWidth="1.6" />
        </svg>
      );
    case 'rocket_pilot':
      return (
        <svg viewBox="0 0 36 36" fill="none" className="w-full h-full" aria-hidden="true">
          <path
            d="M18 4C23.5 9.5 25 16.5 23 24H13C11 16.5 12.5 9.5 18 4Z"
            fill="#F8FAFC"
            stroke="#0F172A"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M13 20L7 25L12 27L13 24" fill={accent} stroke="#0F172A" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M23 20L29 25L24 27L23 24" fill={accent} stroke="#0F172A" strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx="18" cy="14" r="3" fill="#38BDF8" stroke="#0F172A" strokeWidth="1.6" />
          <path d="M15 24.5L18 32L21 24.5H15Z" fill="#FBBF24" />
        </svg>
      );
    case 'phoenix_wing':
      return (
        <svg viewBox="0 0 36 36" fill="none" className="w-full h-full" aria-hidden="true">
          <path
            d="M18 6C20 11 25 10 30 8C28 14 25 17 21 19L24 28L18 24L12 28L15 19C11 17 8 14 6 8C11 10 16 11 18 6Z"
            fill={accent}
            stroke="#0F172A"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="14.5" r="2.6" fill="#FDE047" />
        </svg>
      );
    case 'emerald_shield':
      return (
        <svg viewBox="0 0 36 36" fill="none" className="w-full h-full" aria-hidden="true">
          <path
            d="M18 4L30 9V17.5C30 24.8 24.8 29.8 18 32.5C11.2 29.8 6 24.8 6 17.5V9L18 4Z"
            fill={accent}
            stroke="#0F172A"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M13 18L16.5 21.5L23.5 14"
            stroke="#0F172A"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'thunder_bolt':
      return (
        <svg viewBox="0 0 36 36" fill="none" className="w-full h-full" aria-hidden="true">
          <polygon
            points="20,4 8,20 17,20 15,32 28,15 19,15"
            fill={accent}
            stroke="#0F172A"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'cyber_miner':
    default:
      return (
        <svg viewBox="0 0 36 36" fill="none" className="w-full h-full" aria-hidden="true">
          <path
            d="M7 16C7 10 11.8 6 18 6C24.2 6 29 10 29 16H7Z"
            fill="#FBBF24"
            stroke="#0F172A"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <rect x="5" y="14.5" width="26" height="3.5" rx="1.6" fill="#F59E0B" stroke="#0F172A" strokeWidth="1.6" />
          <circle cx="18" cy="11" r="2.8" fill="#FEF08A" stroke="#0F172A" strokeWidth="1.4" />
          <rect x="8.5" y="18" width="19" height="12.5" rx="4" fill="#F8FAFC" stroke="#0F172A" strokeWidth="1.8" />
          <rect x="11" y="20.5" width="14" height="5.5" rx="2" fill="#0F172A" />
          <circle cx="14.8" cy="23.2" r="1.5" fill={accent} />
          <circle cx="21.2" cy="23.2" r="1.5" fill={accent} />
        </svg>
      );
  }
}

export function GamingAvatar({
  avatarId = 'cyber_miner',
  vipTier,
  size = 'md',
  className = '',
}: GamingAvatarProps) {
  const { lang } = useLanguage();
  const option = AVATAR_OPTIONS.find((item) => item.id === avatarId) ?? AVATAR_OPTIONS[0];
  const label = lang === 'en' ? option.labelEn : lang === 'hi' ? option.labelHi : option.labelBn;

  const sizeClass =
    size === 'sm'
      ? 'w-9 h-9 p-1 rounded-xl border-2'
      : size === 'lg'
      ? 'w-14 h-14 p-1.5 rounded-2xl border-2'
      : 'w-11 h-11 p-1.5 rounded-xl border-2';

  const frameBorder =
    vipTier === 'gold'
      ? 'border-[#FBBF24] shadow-[0_0_12px_rgba(251,191,36,0.35)]'
      : vipTier === 'silver'
      ? 'border-[#CBD5E1]'
      : vipTier === 'bronze'
      ? 'border-[#D97706]'
      : 'border-[#38BDF8]/65';

  return (
    <div
      className={`inline-flex items-center justify-center shrink-0 ${sizeClass} ${frameBorder} ${className}`}
      style={{ backgroundColor: option.bg }}
      title={label}
    >
      <AvatarEmblem id={option.id} accent={option.accent} />
    </div>
  );
}
