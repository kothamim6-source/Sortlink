import React, { useState } from 'react';
import type {
  DeviceRedirectRules,
  GeoRedirectRule,
  UrlHealthStatus,
} from '../../linkpro/types';

export const POPULAR_COUNTRIES: { code: string; label: string }[] = [
  { code: 'BD', label: '🇧🇩 Bangladesh (BD)' },
  { code: 'US', label: '🇺🇸 United States (US)' },
  { code: 'GB', label: '🇬🇧 United Kingdom (GB)' },
  { code: 'IN', label: '🇮🇳 India (IN)' },
  { code: 'PK', label: '🇵🇰 Pakistan (PK)' },
  { code: 'CA', label: '🇨🇦 Canada (CA)' },
  { code: 'AU', label: '🇦🇺 Australia (AU)' },
  { code: 'DE', label: '🇩🇪 Germany (DE)' },
  { code: 'AE', label: '🇦🇪 UAE (AE)' },
  { code: 'SA', label: '🇸🇦 Saudi Arabia (SA)' },
  { code: 'MY', label: '🇲🇾 Malaysia (MY)' },
  { code: 'SG', label: '🇸🇬 Singapore (SG)' },
  { code: 'FR', label: '🇫🇷 France (FR)' },
  { code: 'IT', label: '🇮🇹 Italy (IT)' },
  { code: 'ES', label: '🇪🇸 Spain (ES)' },
  { code: 'NL', label: '🇳🇱 Netherlands (NL)' },
  { code: 'ID', label: '🇮🇩 Indonesia (ID)' },
  { code: 'PH', label: '🇵🇭 Philippines (PH)' },
  { code: 'VN', label: '🇻🇳 Vietnam (VN)' },
  { code: 'TH', label: '🇹🇭 Thailand (TH)' },
  { code: 'JP', label: '🇯🇵 Japan (JP)' },
  { code: 'KR', label: '🇰🇷 South Korea (KR)' },
  { code: 'BR', label: '🇧🇷 Brazil (BR)' },
  { code: 'TR', label: '🇹🇷 Turkey (TR)' },
  { code: 'NG', label: '🇳🇬 Nigeria (NG)' },
  { code: 'ZA', label: '🇿🇦 South Africa (ZA)' },
];

export function formatCountryBadge(code: string): string {
  const found = POPULAR_COUNTRIES.find((c) => c.code === code.toUpperCase());
  if (found) return found.label;
  const upper = code.trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(upper)) {
    const flag = String.fromCodePoint(127397 + upper.charCodeAt(0), 127397 + upper.charCodeAt(1));
    return `${flag} ${upper}`;
  }
  return upper;
}

interface TargetingRulesPanelProps {
  geoRules: GeoRedirectRule[];
  onChangeGeoRules: (next: GeoRedirectRule[]) => void;
  deviceRules: DeviceRedirectRules;
  onChangeDeviceRules: (next: DeviceRedirectRules) => void;
  blockBots: boolean;
  onChangeBlockBots: (next: boolean) => void;
  fbBridgeEnabled?: boolean;
  onChangeFbBridgeEnabled?: (next: boolean) => void;
  botRedirectUrl: string;
  onChangeBotRedirectUrl: (next: string) => void;
  ogTitle?: string;
  onChangeOgTitle?: (next: string) => void;
  ogDescription?: string;
  onChangeOgDescription?: (next: string) => void;
  ogImage?: string;
  onChangeOgImage?: (next: string) => void;
  brokenUrls?: string[];
  urlHealth?: Record<string, UrlHealthStatus>;
}

export const TargetingRulesPanel: React.FC<TargetingRulesPanelProps> = ({
  geoRules,
  onChangeGeoRules,
  deviceRules,
  onChangeDeviceRules,
  blockBots,
  onChangeBlockBots,
  fbBridgeEnabled = true,
  onChangeFbBridgeEnabled,
  botRedirectUrl,
  onChangeBotRedirectUrl,
  ogTitle = '',
  onChangeOgTitle,
  ogDescription = '',
  onChangeOgDescription,
  ogImage = '',
  onChangeOgImage,
  brokenUrls = [],
  urlHealth = {},
}) => {
  const [selectedCountry, setSelectedCountry] = useState('BD');
  const [customCountry, setCustomCountry] = useState('');
  const [draftGeoUrl, setDraftGeoUrl] = useState('');

  const brokenSet = new Set(brokenUrls);

  const handleAddGeoRule = () => {
    const cc = (selectedCountry === 'CUSTOM' ? customCountry : selectedCountry)
      .trim()
      .toUpperCase();
    const rawUrl = draftGeoUrl.trim();
    if (!/^[A-Z]{2}$/.test(cc) || !rawUrl) return;
    const withProto =
      rawUrl.startsWith('http://') || rawUrl.startsWith('https://')
        ? rawUrl
        : `https://${rawUrl}`;
    const filtered = geoRules.filter((r) => r.countryCode.toUpperCase() !== cc);
    onChangeGeoRules([...filtered, { countryCode: cc, url: withProto }]);
    setDraftGeoUrl('');
    if (selectedCountry === 'CUSTOM') setCustomCountry('');
  };

  const handleRemoveGeoRule = (cc: string) => {
    onChangeGeoRules(geoRules.filter((r) => r.countryCode.toUpperCase() !== cc.toUpperCase()));
  };

  const handleDeviceChange = (key: 'android' | 'ios' | 'desktop', value: string) => {
    const next: DeviceRedirectRules = { ...deviceRules };
    if (value.trim()) {
      next[key] = value;
    } else {
      delete next[key];
    }
    onChangeDeviceRules(next);
  };

  const isUrlBroken = (val?: string) => Boolean(val && brokenSet.has(val.trim()));

  return (
    <div className="space-y-4">
      {/* 1. GEO-TARGETING RULES */}
      <div className="rounded-2xl border border-[#c7d2fe] bg-gradient-to-br from-[#eef2ff]/70 via-white to-[#f5f3ff]/70 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div>
            <div className="text-xs font-black text-[#3730a3]">
              🌍 Country Geo-Targeting Rules (Priority 1)
            </div>
            <div className="text-[11px] text-[#475569]">
              Send visitors from a specific country to a dedicated URL (falls back to pool if broken).
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-md bg-[#e0e7ff] text-[#3730a3] text-[10px] font-extrabold">
            {geoRules.length} Country Rule(s)
          </span>
        </div>

        <div className="flex flex-wrap gap-2 items-center mb-2.5">
          <select
            value={selectedCountry}
            onChange={(e) => setSelectedCountry(e.target.value)}
            className="px-3 py-2 border border-[#c7d2fe] rounded-xl text-xs font-bold bg-white text-[#0f172a] outline-none focus:border-[#4f46e5]"
          >
            {POPULAR_COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
            <option value="CUSTOM">🌐 Custom 2-Letter Code...</option>
          </select>

          {selectedCountry === 'CUSTOM' && (
            <input
              type="text"
              maxLength={2}
              value={customCountry}
              onChange={(e) => setCustomCountry(e.target.value.toUpperCase())}
              placeholder="e.g. MX"
              className="w-[82px] px-2.5 py-2 border border-[#c7d2fe] rounded-xl text-xs font-mono-code font-bold uppercase bg-white text-[#0f172a] outline-none focus:border-[#4f46e5]"
            />
          )}

          <input
            type="text"
            value={draftGeoUrl}
            onChange={(e) => setDraftGeoUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddGeoRule();
              }
            }}
            placeholder="https://country-specific-offer.com"
            className="flex-1 min-w-[200px] font-mono-code px-3 py-2 border border-[#c7d2fe] rounded-xl text-xs bg-white text-[#0f172a] outline-none focus:border-[#4f46e5]"
          />

          <button
            type="button"
            onClick={handleAddGeoRule}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#4f46e5] to-[#7c3aed] text-white font-extrabold text-xs cursor-pointer hover:brightness-105 whitespace-nowrap"
          >
            + Add Geo Rule
          </button>
        </div>

        {geoRules.length > 0 && (
          <div className="space-y-1.5">
            {geoRules.map((rule) => {
              const bad = isUrlBroken(rule.url);
              const reason = urlHealth[rule.url.trim()]?.reason;
              return (
                <div
                  key={rule.countryCode}
                  className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
                    bad
                      ? 'bg-[#fef2f2] border-[#ef4444] text-[#b91c1c]'
                      : 'bg-white border-[#ddd6fe] text-[#0f172a]'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                    <span className="px-2 py-0.5 rounded-md bg-[#eef2ff] text-[#4338ca] font-extrabold text-[11px] whitespace-nowrap">
                      {formatCountryBadge(rule.countryCode)}
                    </span>
                    <span className="font-mono-code text-[11.5px] break-all font-semibold">
                      → {rule.url}
                    </span>
                    {bad && (
                      <span className="px-2 py-0.5 rounded-md bg-[#dc2626] text-white text-[10px] font-extrabold">
                        ✕ BROKEN{reason ? `: ${reason}` : ''}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveGeoRule(rule.countryCode)}
                    className="px-2.5 py-1 rounded-lg bg-[#fee2e2] text-[#dc2626] font-extrabold text-[10.5px] hover:bg-[#fecaca] cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. DEVICE TARGETING RULES */}
      <div className="rounded-2xl border border-[#bae6fd] bg-gradient-to-br from-[#f0f9ff]/80 via-white to-[#ecfdf5]/60 p-3.5">
        <div className="mb-2">
          <div className="text-xs font-black text-[#0369a1]">
            📱 Device / OS Targeting (Priority 2)
          </div>
          <div className="text-[11px] text-[#475569]">
            Route Android, iPhone/iPad (iOS), and Desktop visitors to separate offers (optional).
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {([
            {
              key: 'android',
              label: '🤖 Android URL',
              placeholder: 'https://play-or-android-offer.com',
            },
            {
              key: 'ios',
              label: '🍎 iOS (iPhone/iPad) URL',
              placeholder: 'https://ios-offer.com',
            },
            {
              key: 'desktop',
              label: '🖥 Desktop / PC URL',
              placeholder: 'https://desktop-landing.com',
            },
          ] as const).map((dev) => {
            const val = deviceRules[dev.key] || '';
            const bad = isUrlBroken(val);
            return (
              <div key={dev.key}>
                <label className="block text-[11px] font-extrabold text-[#0f172a] mb-1">
                  {dev.label}{' '}
                  {bad && <span className="text-[#dc2626]">(Broken!)</span>}
                </label>
                <input
                  type="text"
                  value={val}
                  onChange={(e) => handleDeviceChange(dev.key, e.target.value)}
                  placeholder={dev.placeholder}
                  className={`w-full font-mono-code px-3 py-2 border rounded-xl text-[11.5px] bg-white outline-none ${
                    bad
                      ? 'border-[#ef4444] text-[#b91c1c] font-bold'
                      : 'border-[#bae6fd] text-[#0f172a] focus:border-[#0284c7]'
                  }`}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. BOT & FACEBOOK CRAWLER SAFE SHIELD */}
      <div className="rounded-2xl border border-[#fde68a] bg-gradient-to-br from-[#fffbeb]/80 via-white to-[#fff7ed]/80 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-black text-[#92400e]">
              🛡️ Facebook &amp; Bot Safe Shield (Auto-Cloaking)
            </div>
            <div className="text-[11px] text-[#78350f]">
              Serves a clean <strong>200 OK OpenGraph Safe Card</strong> (or your Safe URL) to
              Facebook/Meta/WhatsApp preview crawlers, while real human clicks from Facebook go
              straight to your target link.
            </div>
          </div>
          <button
            type="button"
            onClick={() => onChangeBlockBots(!blockBots)}
            className={`px-3.5 py-2 rounded-xl font-extrabold text-xs border cursor-pointer transition-all whitespace-nowrap ${
              blockBots
                ? 'bg-gradient-to-r from-[#059669] to-[#10b981] text-white border-[#059669] shadow-sm'
                : 'bg-white text-[#475569] border-[#cbd5e1] hover:bg-[#f8fafc]'
            }`}
          >
            {blockBots ? '🛡️ FB & Bot Shield: ON' : 'Shield: OFF'}
          </button>
        </div>

        {blockBots && (
          <div className="mt-2.5 pt-2.5 border-t border-[#fde68a] space-y-3">
            {onChangeFbBridgeEnabled && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white/80 border border-[#fcd34d] rounded-xl px-3 py-2.5">
                <div>
                  <div className="text-[11.5px] font-black text-[#92400e]">
                    🧬 Redirect-Chain Cloaking (JS Safe Bridge + No-Referrer)
                  </div>
                  <div className="text-[10.5px] text-[#78350f]">
                    Hides final Adsterra/WhatsApp URL from Facebook&apos;s inline scanner using
                    obfuscated JS bridge &amp; strips Referer. Turn OFF only if you prefer raw 302.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onChangeFbBridgeEnabled(!fbBridgeEnabled)}
                  className={`px-3 py-1.5 rounded-lg font-extrabold text-[11px] border cursor-pointer whitespace-nowrap ${
                    fbBridgeEnabled
                      ? 'bg-[#059669] text-white border-[#059669]'
                      : 'bg-[#f8fafc] text-[#475569] border-[#cbd5e1]'
                  }`}
                >
                  {fbBridgeEnabled ? '🧬 Safe Bridge: ON' : 'Raw 302 Redirect'}
                </button>
              </div>
            )}

            {onChangeOgTitle && onChangeOgDescription && onChangeOgImage && (
              <div className="bg-white/85 border border-[#e2e8f0] rounded-xl p-3 space-y-2">
                <div className="text-[11.5px] font-black text-[#0f172a]">
                  🖼️ Facebook OpenGraph Preview Card (Auto-served to FB/Meta Crawlers)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10.5px] font-extrabold text-[#334155] mb-1">
                      Preview Title (og:title — optional)
                    </label>
                    <input
                      type="text"
                      value={ogTitle}
                      onChange={(e) => onChangeOgTitle(e.target.value)}
                      placeholder="e.g. 2026 Lifestyle & Daily Tech Tips"
                      className="w-full px-3 py-2 border border-[#cbd5e1] rounded-lg text-xs bg-white text-[#0f172a] outline-none focus:border-[#059669]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-extrabold text-[#334155] mb-1">
                      Cover Image URL (og:image — leave blank for built-in cover)
                    </label>
                    <input
                      type="text"
                      value={ogImage}
                      onChange={(e) => onChangeOgImage(e.target.value)}
                      placeholder="Auto: https://<your-domain>/og-cover.jpg"
                      className="w-full font-mono-code px-3 py-2 border border-[#cbd5e1] rounded-lg text-xs bg-white text-[#0f172a] outline-none focus:border-[#059669]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10.5px] font-extrabold text-[#334155] mb-1">
                    Preview Description (og:description — optional)
                  </label>
                  <input
                    type="text"
                    value={ogDescription}
                    onChange={(e) => onChangeOgDescription(e.target.value)}
                    placeholder="e.g. Explore helpful insights, step-by-step guides, and curated community resources."
                    className="w-full px-3 py-2 border border-[#cbd5e1] rounded-lg text-xs bg-white text-[#0f172a] outline-none focus:border-[#059669]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-extrabold text-[#92400e] mb-1">
                Custom Safe URL for Facebook / Bots (Optional — leave empty to auto-serve the OpenGraph Safe Card above)
              </label>
              <input
                type="text"
                value={botRedirectUrl}
                onChange={(e) => onChangeBotRedirectUrl(e.target.value)}
                placeholder="e.g. https://en.wikipedia.org/wiki/Technology (optional)"
                className="w-full font-mono-code px-3 py-2 border border-[#fcd34d] rounded-xl text-xs bg-white text-[#0f172a] outline-none focus:border-[#d97706]"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
