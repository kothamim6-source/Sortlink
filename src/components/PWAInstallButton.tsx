import { Download, ExternalLink, MoreVertical, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLanguage } from '../i18n';

function sanitizeApkUrl(raw?: string): string {
  const val = (raw ?? '').trim();
  if (!val) return '';
  if (/^https?:\/\//i.test(val) || val.startsWith('/')) {
    return val;
  }
  return '';
}

function triggerDirectFileDownload(url: string) {
  if (typeof document === 'undefined') return;
  const a = document.createElement('a');
  a.href = url;
  a.setAttribute('download', '19-20-Ad-mining.apk');
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function useBrowserEnv() {
  return useMemo(() => {
    if (typeof navigator === 'undefined' || typeof window === 'undefined') {
      return {
        isAndroid: false,
        isMobile: false,
        isInAppBrowser: false,
        chromeIntentUrl: '',
      };
    }
    const ua = navigator.userAgent || '';
    const isAndroid = /Android/i.test(ua);
    const isMobile = /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(ua);
    const isInAppBrowser = /FBAN|FBAV|Instagram|Line|Telegram|WhatsApp|Snapchat|TikTok|wv\)/i.test(
      ua
    );
    const hostAndPath = `${window.location.host}${window.location.pathname}${window.location.search}`;
    const scheme = window.location.protocol.replace(':', '') || 'https';
    const chromeIntentUrl = isAndroid
      ? `intent://${hostAndPath}#Intent;scheme=${scheme};package=com.android.chrome;end`
      : '';
    return { isAndroid, isMobile, isInAppBrowser, chromeIntentUrl };
  }, []);
}

export function PWAInstallButton({
  compact = false,
  apkUrl,
  onNotify,
}: {
  compact?: boolean;
  apkUrl?: string;
  onNotify?: (type: 'success' | 'warning' | 'error', text: string) => void;
}) {
  const { L, t } = useLanguage();
  const { isInstalled, isIOS, inIframe, promptInstall } = usePWAInstall();
  const { isAndroid, isInAppBrowser, chromeIntentUrl } = useBrowserEnv();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [installing, setInstalling] = useState(false);

  const safeApkUrl = sanitizeApkUrl(apkUrl);

  if (isInstalled) return null;

  const handleClick = async () => {
    setInstalling(true);
    try {
      const outcome = await promptInstall();
      if (outcome === 'accepted') {
        onNotify?.(
          'success',
          L(
            'অ্যাপটি সরাসরি আপনার ডিভাইসে ইনস্টল হচ্ছে!',
            'App is installing directly on your device!',
            'ऐप सीधे आपके डिवाइस पर इंस्टॉल हो रहा है!'
          )
        );
        return;
      }
      if (outcome === 'dismissed') {
        return;
      }
      if (safeApkUrl) {
        triggerDirectFileDownload(safeApkUrl);
        onNotify?.(
          'success',
          L(
            'অ্যান্ড্রয়েড অ্যাপ (.apk) ডাউনলোড শুরু হয়েছে!',
            'Android app (.apk) download started!',
            'एंड्रॉइड ऐप (.apk) डाउनलोड शुरू हो गया है!'
          )
        );
        return;
      }
      if (inIframe) {
        onNotify?.(
          'warning',
          L(
            'প্রিভিউ ফ্রেমের ভেতরে ব্রাউজার সরাসরি ইনস্টল ব্লক করে। আপনার মূল সাইটে (Chrome) ওপেন করে ইনস্টল চাপুন।',
            'Browsers block direct app installation inside an embedded preview frame. Open your live site directly in Chrome to install.',
            'ब्राउज़र एम्बेडेड प्रीव्यू फ़्रेम के अंदर सीधे इंस्टॉल को ब्लॉक करता है। सीधे Chrome में खोलकर इंस्टॉल करें।'
          )
        );
        return;
      }
      setShowGuideModal(true);
    } finally {
      setInstalling(false);
    }
  };

  return (
    <>
      <button
        type="button"
        disabled={installing}
        onClick={() => void handleClick()}
        title={L('অ্যাপ ডাউনলোড / ইনস্টল করুন', 'Download / Install App', 'ऐप डाउनलोड / इंस्टॉल करें')}
        className={`game-btn game-btn-blue pwa-app-btn inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl font-bold text-white whitespace-nowrap ${
          compact ? 'h-9 px-2.5 text-xs' : 'h-10 px-3 text-xs sm:text-sm'
        }`}
      >
        <Download className="h-3.5 w-3.5 shrink-0 pwa-app-icon" />
        <span>
          {installing
            ? L('ইনস্টল হচ্ছে...', 'Installing...', 'इंस्टॉल हो रहा है...')
            : L('ইনস্টল', 'Install', 'इंस्टॉल')}
        </span>
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            className="game-panel w-full max-w-sm p-5 text-[#F8FAFC] space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#38BDF8]/40 bg-[#0EA5E9]/20 text-[#38BDF8]">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-extrabold text-white">
                    {L('অ্যাপ হিসেবে ইনস্টল করুন', 'Install as App', 'ऐप के रूप में इंस्टॉल करें')}
                  </h3>
                  <p className="text-[11px] text-[#94A3B8]">19-20 Ad mining</p>
                </div>
              </div>
              <button
                type="button"
                aria-label={t('btn_close')}
                onClick={() => setShowGuideModal(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#334155] bg-[#1E293B] text-[#CBD5E1] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="game-subpanel space-y-2.5 p-3.5 text-xs text-[#CBD5E1]">
                <p className="font-semibold text-[#FCD34D]">
                  {L(
                    'iPhone / iPad (Safari)-তে ইনস্টল করতে:',
                    'To install on iPhone / iPad (Safari):',
                    'iPhone / iPad (Safari) पर इंस्टॉल करने के लिए:'
                  )}
                </p>
                <div className="flex items-center gap-2.5">
                  <Share className="h-4 w-4 shrink-0 text-[#38BDF8]" />
                  <span>
                    {L('১. ব্রাউজারের নিচের ', '1. Tap the ', '1. ब्राउज़र के नीचे ')}{' '}
                    <strong className="text-white">Share</strong>{' '}
                    {L('বাটনে ট্যাপ করুন', 'button at the bottom', 'बटन पर टैप करें')}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <PlusSquare className="h-4 w-4 shrink-0 text-[#34D399]" />
                  <span>
                    {L('২. ', '2. Select ', '2. ')}{' '}
                    <strong className="text-white">Add to Home Screen</strong>{' '}
                    {L('নির্বাচন করুন', '', 'चुनें')}
                  </span>
                </div>
              </div>
            ) : (
              <div className="game-subpanel space-y-2.5 p-3.5 text-xs text-[#CBD5E1]">
                <p className="font-semibold text-[#FCD34D]">
                  {isInAppBrowser
                    ? L(
                        'আপনি ইন-অ্যাপ ব্রাউজারে আছেন — সরাসরি অ্যাপ ইনস্টল করতে নিচের বাটনে চাপুন বা মেনু ব্যবহার করুন:',
                        'You are inside an in-app browser. Open in Chrome for 1-tap install or use menu:',
                        'आप इन-ऐप ब्राउज़र में हैं। 1-टैप इंस्टॉल के लिए Chrome में खोलें या मेनू का उपयोग करें:'
                      )
                    : L(
                        'এই ব্রাউজারে সরাসরি অ্যাপ ইনস্টল করতে:',
                        'To install directly from this browser:',
                        'इस ब्राउज़र से सीधे इंस्टॉल करने के लिए:'
                      )}
                </p>
                <div className="flex items-start gap-2.5">
                  <MoreVertical className="h-4 w-4 shrink-0 text-[#38BDF8] mt-0.5" />
                  <span>
                    {L('১. ব্রাউজারের উপরের/নিচের ', '1. Tap the browser menu ', '1. ब्राउज़र मेनू ')}{' '}
                    <strong className="text-white">(⋮ / ≡)</strong>{' '}
                    {L('বাটনে ট্যাপ করুন', 'button', 'बटन पर टैप करें')}
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <PlusSquare className="h-4 w-4 shrink-0 text-[#34D399] mt-0.5" />
                  <span>
                    {L('২. ', '2. Tap ', '2. ')}{' '}
                    <strong className="text-white">
                      {L('Install app / Add to Home screen', 'Install app / Add to Home screen', 'Install app / Add to Home screen')}
                    </strong>{' '}
                    {L('চাপুন — সাথে সাথেই ফোনে অ্যাপ ইনস্টল হয়ে যাবে।', 'to install directly onto your home screen.', 'चुनें — ऐप सीधे होम स्क्रीन पर इंस्टॉल हो जाएगा।')}
                  </span>
                </div>
              </div>
            )}

            {isAndroid && chromeIntentUrl && (
              <a
                href={chromeIntentUrl}
                className="game-btn game-btn-green w-full h-10 text-xs font-extrabold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {L('Chrome-এ খুলে ১-ট্যাপ ইনস্টল করুন', 'Open in Chrome (1-Tap Install)', 'Chrome में खोलें (1-टैप इंस्टॉल)')}
              </a>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="game-btn game-btn-gold w-full h-10 text-sm font-bold text-[#0F172A]"
            >
              {L('বুঝেছি', 'Got it', 'समझ गया')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function PWAInstallBanner({
  apkUrl,
  onNotify,
}: {
  apkUrl?: string;
  onNotify?: (type: 'success' | 'warning' | 'error', text: string) => void;
}) {
  const { L, t } = useLanguage();
  const { canNativeInstall, isInstalled, isIOS, inIframe, promptInstall } = usePWAInstall();
  const { isAndroid, isMobile, chromeIntentUrl } = useBrowserEnv();
  const [dismissed, setDismissed] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [showFallbackSheet, setShowFallbackSheet] = useState(false);

  const safeApkUrl = sanitizeApkUrl(apkUrl);
  const shouldShowBanner =
    !isInstalled && !dismissed && !inIframe && (canNativeInstall || Boolean(safeApkUrl) || isMobile);

  if (!shouldShowBanner) return null;

  const handleInstall = async () => {
    setInstalling(true);
    try {
      const outcome = await promptInstall();
      if (outcome === 'accepted') {
        onNotify?.(
          'success',
          L(
            'অ্যাপটি সরাসরি আপনার ডিভাইসে ইনস্টল হচ্ছে!',
            'App is installing directly on your device!',
            'ऐप सीधे आपके डिवाइस पर इंस्टॉल हो रहा है!'
          )
        );
        return;
      }
      if (outcome === 'dismissed') return;
      if (safeApkUrl) {
        triggerDirectFileDownload(safeApkUrl);
        onNotify?.(
          'success',
          L(
            'অ্যান্ড্রয়েড অ্যাপ (.apk) ডাউনলোড শুরু হয়েছে!',
            'Android app (.apk) download started!',
            'एंड्रॉइड ऐप (.apk) डाउनलोड शुरू हो गया है!'
          )
        );
        return;
      }
      setShowFallbackSheet(true);
    } finally {
      setInstalling(false);
    }
  };

  return (
    <>
      <div className="mb-4 rounded-2xl bg-gradient-to-r from-[#13294B] via-[#183563] to-[#13294B] border-2 border-[#38BDF8]/65 px-3.5 py-2.5 flex items-center justify-between gap-3 shadow-lg">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/pwa-192x192.png"
            alt="19-20 Ad mining"
            className="w-10 h-10 rounded-xl border border-[#38BDF8]/50 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-extrabold text-white truncate">
              {L('19-20 Ad mining অ্যাপ', '19-20 Ad mining App', '19-20 Ad mining ऐप')}
            </p>
            <p className="text-[11px] text-[#CBD5E1] truncate">
              {safeApkUrl
                ? L(
                    'যেকোনো ব্রাউজার থেকে সরাসরি অ্যাপ ডাউনলোড/ইনস্টল করুন',
                    'Download or install directly from any browser',
                    'किसी भी ब्राउज़र से सीधे डाउनलोड या इंस्टॉल करें'
                  )
                : L(
                    'সরাসরি আপনার ফোনে অ্যাপ হিসেবে ইনস্টল করুন',
                    'Install directly on your phone as an app',
                    'सीधे अपने फ़ोन पर ऐप के रूप में इंस्टॉल करें'
                  )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={installing}
            onClick={() => void handleInstall()}
            className="game-btn game-btn-blue pwa-app-btn h-9 px-3 text-xs font-extrabold whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 pwa-app-icon" />
            <span>
              {installing
                ? L('হচ্ছে...', 'Wait...', 'रुकें...')
                : safeApkUrl
                ? L('ডাউনলোড', 'Download', 'डाउनलोड')
                : L('ইনস্টল', 'Install', 'इंस्टॉल')}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label={t('btn_close')}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#334155] bg-[#1E293B] text-[#CBD5E1] hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {showFallbackSheet && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowFallbackSheet(false)}
        >
          <div
            className="game-panel w-full max-w-sm p-5 text-[#F8FAFC] space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#38BDF8]/40 bg-[#0EA5E9]/20 text-[#38BDF8]">
                  <Smartphone className="h-5 w-5" />
                </div>
                <h3 className="font-display text-base font-extrabold text-white">
                  {L('অ্যাপ হিসেবে ইনস্টল করুন', 'Install as App', 'ऐप के रूप में इंस्टॉल करें')}
                </h3>
              </div>
              <button
                type="button"
                aria-label={t('btn_close')}
                onClick={() => setShowFallbackSheet(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#334155] bg-[#1E293B] text-[#CBD5E1] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="game-subpanel space-y-2 p-3.5 text-xs text-[#CBD5E1]">
              {isIOS ? (
                <p>
                  {L(
                    'Safari-এর নিচের Share বাটনে চাপ দিয়ে "Add to Home Screen" সিলেক্ট করুন।',
                    'Tap Share at the bottom of Safari and choose "Add to Home Screen".',
                    'Safari के नीचे Share बटन पर टैप करके "Add to Home Screen" चुनें।'
                  )}
                </p>
              ) : (
                <p>
                  {L(
                    'আপনার ব্রাউজারের মেনু (⋮ বা ≡) থেকে "Install app" অথবা "Add to Home screen" চাপলেই অ্যাপটি সরাসরি ফোনে সেটআপ হয়ে যাবে।',
                    'Open your browser menu (⋮ or ≡) and tap "Install app" or "Add to Home screen".',
                    'अपने ब्राउज़र मेनू (⋮ या ≡) से "Install app" या "Add to Home screen" चुनें।'
                  )}
                </p>
              )}
            </div>
            {isAndroid && chromeIntentUrl && (
              <a
                href={chromeIntentUrl}
                className="game-btn game-btn-green w-full h-10 text-xs font-extrabold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {L('Chrome-এ খুলে ১-ট্যাপ ইনস্টল করুন', 'Open in Chrome (1-Tap Install)', 'Chrome में खोलें')}
              </a>
            )}
            <button
              type="button"
              onClick={() => setShowFallbackSheet(false)}
              className="game-btn game-btn-gold w-full h-10 text-sm font-bold text-[#0F172A]"
            >
              {L('বুঝেছি', 'Got it', 'समझ गया')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
