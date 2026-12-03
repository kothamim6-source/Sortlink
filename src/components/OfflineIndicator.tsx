import {WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../hooks/usePWAInstall';
import {useLanguage} from '../i18n';

export function OfflineIndicator() {
  const {L} = useLanguage();
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-xl border-2 border-[#EF4444]/60 bg-[#1B1120]/95 px-4 py-2 text-xs font-bold text-[#FCA5A5] shadow-2xl backdrop-blur-md"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-[#F87171]" />
      <span>
        {L(
          'ইন্টারনেট সংযোগ বিচ্ছিন্ন! অনলাইন হলে আবার সিঙ্ক হবে।',
          'You are offline! Data will sync when back online.',
          'इंटरनेट कनेक्शन बंद है! ऑनलाइन आने पर सिंक होगा।'
        )}
      </span>
    </div>
  );
}
