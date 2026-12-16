import {
  AlertTriangle,
  Globe,
  Image as ImageIcon,
  Lock,
  Monitor,
  Plus,
  Shield,
  Smartphone,
  Tag,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import React, { useRef, useState } from 'react';
import type {
  DeviceRedirectRules,
  GeoRedirectRule,
  UrlHealthStatus,
  UtmConfig,
} from '../../linkpro/types';

export const DEFAULT_UTM_CONFIG: UtmConfig = {
  enabled: false,
  utmSource: 'facebook',
  utmMedium: 'social',
  utmCampaign: '{campaign}',
  utmContent: '{slug}_{os}',
  utmTerm: '',
};

const UTM_PRESETS: Array<{
  label: string;
  source: string;
  medium: string;
  campaign: string;
  content: string;
}> = [
  {
    label: 'Facebook Ads',
    source: 'facebook',
    medium: 'cpc',
    campaign: '{campaign}',
    content: '{slug}_{os}',
  },
  {
    label: 'TikTok',
    source: 'tiktok',
    medium: 'social',
    campaign: '{campaign}',
    content: '{country}_{device}',
  },
  {
    label: 'Instagram',
    source: 'instagram',
    medium: 'story',
    campaign: '{campaign}',
    content: '{slug}_{os}',
  },
  {
    label: 'WhatsApp / TG',
    source: 'whatsapp',
    medium: 'share',
    campaign: '{campaign}',
    content: '{country}',
  },
  {
    label: 'Google',
    source: 'google',
    medium: 'cpc',
    campaign: '{campaign}',
    content: '{slug}_{country}',
  },
];

const UTM_MACROS = [
  '{slug}',
  '{campaign}',
  '{country}',
  '{device}',
  '{os}',
  '{browser}',
  '{domain}',
] as const;

export const POPULAR_COUNTRIES: { code: string; label: string }[] = [
  { code: 'BD', label: 'Bangladesh (BD)' },
  { code: 'US', label: 'United States (US)' },
  { code: 'GB', label: 'United Kingdom (GB)' },
  { code: 'IN', label: 'India (IN)' },
  { code: 'PK', label: 'Pakistan (PK)' },
  { code: 'CA', label: 'Canada (CA)' },
  { code: 'AU', label: 'Australia (AU)' },
  { code: 'DE', label: 'Germany (DE)' },
  { code: 'AE', label: 'UAE (AE)' },
  { code: 'SA', label: 'Saudi Arabia (SA)' },
  { code: 'MY', label: 'Malaysia (MY)' },
  { code: 'SG', label: 'Singapore (SG)' },
  { code: 'FR', label: 'France (FR)' },
  { code: 'IT', label: 'Italy (IT)' },
  { code: 'ES', label: 'Spain (ES)' },
  { code: 'NL', label: 'Netherlands (NL)' },
  { code: 'ID', label: 'Indonesia (ID)' },
  { code: 'PH', label: 'Philippines (PH)' },
  { code: 'VN', label: 'Vietnam (VN)' },
  { code: 'TH', label: 'Thailand (TH)' },
  { code: 'JP', label: 'Japan (JP)' },
  { code: 'KR', label: 'South Korea (KR)' },
  { code: 'BR', label: 'Brazil (BR)' },
  { code: 'TR', label: 'Turkey (TR)' },
  { code: 'NG', label: 'Nigeria (NG)' },
  { code: 'ZA', label: 'South Africa (ZA)' },
];

export function formatCountryBadge(code: string): string {
  const found = POPULAR_COUNTRIES.find((c) => c.code === code.toUpperCase());
  if (found) return found.label;
  return code.trim().toUpperCase();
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
  inAppBreakout?: boolean;
  onChangeInAppBreakout?: (next: boolean) => void;
  utmConfig?: UtmConfig;
  onChangeUtmConfig?: (next: UtmConfig) => void;
  botRedirectUrl: string;
  onChangeBotRedirectUrl: (next: string) => void;
  ogTitle?: string;
  onChangeOgTitle?: (next: string) => void;
  ogDescription?: string;
  onChangeOgDescription?: (next: string) => void;
  ogImage?: string;
  onChangeOgImage?: (next: string) => void;
  onUploadOgImage?: (file: File) => Promise<string | null>;
  imageLockReason?: string;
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
  fbBridgeEnabled = false,
  onChangeFbBridgeEnabled,
  inAppBreakout = false,
  onChangeInAppBreakout,
  utmConfig,
  onChangeUtmConfig,
  botRedirectUrl,
  onChangeBotRedirectUrl,
  ogTitle = '',
  onChangeOgTitle,
  ogDescription = '',
  onChangeOgDescription,
  ogImage = '',
  onChangeOgImage,
  onUploadOgImage,
  imageLockReason = '',
  brokenUrls = [],
  urlHealth = {},
}) => {
  const [selectedCountry, setSelectedCountry] = useState('BD');
  const [customCountry, setCustomCountry] = useState('');
  const [draftGeoUrl, setDraftGeoUrl] = useState('');
  const [uploadingOg, setUploadingOg] = useState(false);
  const [focusedUtmField, setFocusedUtmField] = useState<
    'utmSource' | 'utmMedium' | 'utmCampaign' | 'utmContent' | 'utmTerm'
  >('utmContent');
  const ogFileInputRef = useRef<HTMLInputElement | null>(null);

  const activeUtm: UtmConfig = utmConfig || DEFAULT_UTM_CONFIG;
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

  const handleOgFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUploadOgImage || !onChangeOgImage) return;
    setUploadingOg(true);
    try {
      const uploadedUrl = await onUploadOgImage(file);
      if (uploadedUrl) {
        onChangeOgImage(uploadedUrl);
      }
    } finally {
      setUploadingOg(false);
    }
  };

  const updateUtm = (patch: Partial<UtmConfig>) => {
    if (!onChangeUtmConfig) return;
    onChangeUtmConfig({ ...activeUtm, ...patch });
  };

  const insertMacroIntoUtm = (macro: string) => {
    if (!onChangeUtmConfig) return;
    const curVal = activeUtm[focusedUtmField] || '';
    const sep = curVal && !curVal.endsWith('_') && !curVal.endsWith('-') ? '_' : '';
    updateUtm({ [focusedUtmField]: `${curVal}${sep}${macro}` });
  };

  const buildUtmPreviewQuery = () => {
    const sample: Record<string, string> = {
      '{slug}': 'news-a8k2',
      '{campaign}': 'summer',
      '{country}': 'BD',
      '{device}': 'mobile',
      '{os}': 'android',
      '{browser}': 'chrome',
      '{domain}': 'go.example.com',
    };
    const sub = (val: string) => {
      let out = (val || '').trim();
      for (const [k, v] of Object.entries(sample)) {
        out = out.split(k).join(v);
      }
      return out;
    };
    const p = new URLSearchParams();
    if (activeUtm.utmSource.trim()) p.set('utm_source', sub(activeUtm.utmSource));
    if (activeUtm.utmMedium.trim()) p.set('utm_medium', sub(activeUtm.utmMedium));
    if (activeUtm.utmCampaign.trim()) p.set('utm_campaign', sub(activeUtm.utmCampaign));
    if (activeUtm.utmContent.trim()) p.set('utm_content', sub(activeUtm.utmContent));
    if (activeUtm.utmTerm.trim()) p.set('utm_term', sub(activeUtm.utmTerm));
    const qs = p.toString();
    return qs ? `https://your-offer.com/?${qs}` : 'https://your-offer.com/';
  };

  const isUrlBroken = (val?: string) => Boolean(val && brokenSet.has(val.trim()));

  return (
    <div className="space-y-3.5">
      {/* 1. GEO-TARGETING RULES */}
      <div className="rounded-xl border border-slate-800 bg-[#0b1120] p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[#0f172a] border border-slate-700 flex items-center justify-center text-indigo-400 shrink-0 mt-0.5">
              <Globe className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-100">
                Country Geo-Targeting (Priority 1)
              </div>
              <div className="text-[11.5px] text-slate-400 mt-0.5">
                Route visitors from specific countries to dedicated URLs (falls back to main pool if unreachable).
              </div>
            </div>
          </div>
          <span className="text-[11px] font-semibold text-slate-400 tabular-nums shrink-0">
            {geoRules.length} rule{geoRules.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex gap-2">
            <select
              value={selectedCountry}
              onChange={(e) => setSelectedCountry(e.target.value)}
              className="flex-1 sm:flex-none px-3 py-2 border border-slate-700 rounded-xl text-xs font-medium bg-[#0f172a] text-slate-100 outline-none focus:border-indigo-500"
            >
              {POPULAR_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
              <option value="CUSTOM">Custom 2-Letter Code...</option>
            </select>

            {selectedCountry === 'CUSTOM' && (
              <input
                type="text"
                maxLength={2}
                value={customCountry}
                onChange={(e) => setCustomCountry(e.target.value.toUpperCase())}
                placeholder="MX"
                className="w-20 px-2.5 py-2 border border-slate-700 rounded-xl text-xs font-mono-code font-semibold uppercase bg-[#0f172a] text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500"
              />
            )}
          </div>

          <div className="flex flex-1 gap-2 min-w-0">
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
              className="flex-1 min-w-0 font-mono-code px-3 py-2 border border-slate-700 rounded-xl text-xs bg-[#0f172a] text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500"
            />

            <button
              type="button"
              onClick={handleAddGeoRule}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-indigo-600 text-white font-semibold text-xs cursor-pointer hover:bg-indigo-500 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        </div>

        {geoRules.length > 0 && (
          <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-[#0f172a] overflow-hidden">
            {geoRules.map((rule) => {
              const bad = isUrlBroken(rule.url);
              const reason = urlHealth[rule.url.trim()]?.reason;
              return (
                <div
                  key={rule.countryCode}
                  className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs ${
                    bad ? 'bg-red-950/35 text-red-200' : 'text-slate-100'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                    <span className="font-semibold text-[11.5px] text-slate-200 whitespace-nowrap">
                      {formatCountryBadge(rule.countryCode)}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="font-mono-code text-[11.5px] break-all text-slate-300">
                      {rule.url}
                    </span>
                    {bad && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-semibold">
                        <AlertTriangle className="w-3 h-3" />
                        <span>Broken{reason ? `: ${reason}` : ''}</span>
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveGeoRule(rule.countryCode)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-red-400 hover:bg-red-950/60 font-medium text-[11px] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. DEVICE TARGETING RULES */}
      <div className="rounded-xl border border-slate-800 bg-[#0b1120] p-4 space-y-3">
        <div className="flex items-start gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-[#0f172a] border border-slate-700 flex items-center justify-center text-indigo-400 shrink-0 mt-0.5">
            <Monitor className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-100">
              Device &amp; OS Targeting (Priority 2)
            </div>
            <div className="text-[11.5px] text-slate-400 mt-0.5">
              Optional URLs per operating system before falling back to the main pool.
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {(
            [
              {
                key: 'android',
                label: 'Android URL',
                placeholder: 'https://android-offer.com',
              },
              {
                key: 'ios',
                label: 'iOS (iPhone/iPad) URL',
                placeholder: 'https://ios-offer.com',
              },
              {
                key: 'desktop',
                label: 'Desktop / PC URL',
                placeholder: 'https://desktop-offer.com',
              },
            ] as const
          ).map((dev) => {
            const val = deviceRules[dev.key] || '';
            const bad = isUrlBroken(val);
            return (
              <div key={dev.key}>
                <label className="flex items-center justify-between text-[11px] font-medium text-slate-300 mb-1">
                  <span>{dev.label}</span>
                  {bad && <span className="text-red-400 font-semibold">Broken</span>}
                </label>
                <input
                  type="text"
                  value={val}
                  onChange={(e) => handleDeviceChange(dev.key, e.target.value)}
                  placeholder={dev.placeholder}
                  className={`w-full font-mono-code px-3 py-2 border rounded-xl text-[11.5px] bg-[#0f172a] outline-none ${
                    bad
                      ? 'border-red-500 text-red-300 font-medium'
                      : 'border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-indigo-500'
                  }`}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. IN-APP BROWSER BREAKOUT */}
      {onChangeInAppBreakout && (
        <div className="rounded-xl border border-slate-800 bg-[#0b1120] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <div className="w-7 h-7 rounded-lg bg-[#0f172a] border border-slate-700 flex items-center justify-center text-indigo-400 shrink-0 mt-0.5">
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-100">
                  In-App Browser Breakout (FB / IG / TikTok → Chrome / Safari)
                </div>
                <div className="text-[11.5px] text-slate-400 mt-0.5 leading-relaxed">
                  Escapes in-app WebViews and opens the link in Chrome (Android) or Safari (iOS)
                  for cleaner logins and conversions.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onChangeInAppBreakout(!inAppBreakout)}
              className={`px-3.5 py-2 rounded-xl font-semibold text-xs border cursor-pointer transition-colors whitespace-nowrap ${
                inAppBreakout
                  ? 'bg-emerald-600 text-white border-emerald-500 hover:bg-emerald-500'
                  : 'bg-[#0f172a] text-slate-300 border-slate-700 hover:bg-slate-800'
              }`}
            >
              {inAppBreakout ? 'Breakout: ON' : 'Breakout: OFF'}
            </button>
          </div>
        </div>
      )}

      {/* 4. AUTO UTM BUILDER WITH MACROS */}
      {onChangeUtmConfig && (
        <div className="rounded-xl border border-slate-800 bg-[#0b1120] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <div className="w-7 h-7 rounded-lg bg-[#0f172a] border border-slate-700 flex items-center justify-center text-indigo-400 shrink-0 mt-0.5">
                <Tag className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-100">
                  Auto UTM Builder &amp; Dynamic Macros
                </div>
                <div className="text-[11.5px] text-slate-400 mt-0.5">
                  Automatically appends <code className="font-mono-code text-indigo-300">utm_source</code>,{' '}
                  <code className="font-mono-code text-indigo-300">utm_medium</code>, and live visitor tokens on
                  every redirect.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => updateUtm({ enabled: !activeUtm.enabled })}
              className={`px-3.5 py-2 rounded-xl font-semibold text-xs border cursor-pointer transition-colors whitespace-nowrap ${
                activeUtm.enabled
                  ? 'bg-indigo-600 text-white border-indigo-500 hover:bg-indigo-500'
                  : 'bg-[#0f172a] text-slate-300 border-slate-700 hover:bg-slate-800'
              }`}
            >
              {activeUtm.enabled ? 'Auto UTM: ON' : 'Auto UTM: OFF'}
            </button>
          </div>

          {activeUtm.enabled && (
            <div className="mt-3.5 pt-3.5 border-t border-slate-800 space-y-3">
              {/* Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-400 mr-1">Presets:</span>
                {UTM_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      updateUtm({
                        enabled: true,
                        utmSource: preset.source,
                        utmMedium: preset.medium,
                        utmCampaign: preset.campaign,
                        utmContent: preset.content,
                      })
                    }
                    className="px-2.5 py-1 rounded-lg border border-slate-700 bg-[#0f172a] text-slate-200 font-medium text-[11px] hover:bg-slate-800 cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {(
                  [
                    {
                      key: 'utmSource',
                      label: 'utm_source',
                      placeholder: 'facebook',
                    },
                    {
                      key: 'utmMedium',
                      label: 'utm_medium',
                      placeholder: 'cpc',
                    },
                    {
                      key: 'utmCampaign',
                      label: 'utm_campaign',
                      placeholder: '{campaign}',
                    },
                    {
                      key: 'utmContent',
                      label: 'utm_content',
                      placeholder: '{slug}_{os}',
                    },
                    {
                      key: 'utmTerm',
                      label: 'utm_term (opt)',
                      placeholder: '{country}',
                    },
                  ] as const
                ).map((field) => (
                  <div key={field.key}>
                    <label className="block text-[11px] font-medium text-slate-300 mb-1 font-mono-code">
                      {field.label}
                    </label>
                    <input
                      type="text"
                      value={activeUtm[field.key]}
                      onFocus={() => setFocusedUtmField(field.key)}
                      onChange={(e) => updateUtm({ [field.key]: e.target.value })}
                      placeholder={field.placeholder}
                      className={`w-full font-mono-code px-2.5 py-2 border rounded-xl text-[11.5px] bg-[#0f172a] text-slate-100 placeholder:text-slate-500 outline-none ${
                        focusedUtmField === field.key
                          ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                          : 'border-slate-700'
                      }`}
                    />
                  </div>
                ))}
              </div>

              {/* Dynamic Macro Buttons */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-400 mr-1">
                  Insert into <span className="font-mono-code font-medium text-indigo-300">{focusedUtmField}</span>:
                </span>
                {UTM_MACROS.map((macro) => (
                  <button
                    key={macro}
                    type="button"
                    onClick={() => insertMacroIntoUtm(macro)}
                    className="px-2 py-0.5 rounded-md border border-slate-700 bg-[#0f172a] text-slate-200 font-mono-code font-medium text-[11px] hover:bg-slate-800 cursor-pointer"
                  >
                    + {macro}
                  </button>
                ))}
              </div>

              {/* Live Query Preview */}
              <div className="bg-[#0f172a] border border-slate-800 rounded-xl px-3 py-2 text-[11px] font-mono-code text-slate-300 break-all">
                <span className="font-sans font-semibold text-slate-400 mr-1.5">Sample:</span>
                {buildUtmPreviewQuery()}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. BOT & FACEBOOK CRAWLER SAFE SHIELD */}
      <div className="rounded-xl border border-slate-800 bg-[#0b1120] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <div className="w-7 h-7 rounded-lg bg-[#0f172a] border border-slate-700 flex items-center justify-center text-indigo-400 shrink-0 mt-0.5">
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-100">
                Facebook &amp; Bot Safe Shield (Auto-Cloaking)
              </div>
              <div className="text-[11.5px] text-slate-400 mt-0.5 leading-relaxed">
                Serves a 200 OK OpenGraph safe page or custom safe URL to preview crawlers while
                human clicks route straight to your destination.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onChangeBlockBots(!blockBots)}
            className={`px-3.5 py-2 rounded-xl font-semibold text-xs border cursor-pointer transition-colors whitespace-nowrap ${
              blockBots
                ? 'bg-emerald-600 text-white border-emerald-500 hover:bg-emerald-500'
                : 'bg-[#0f172a] text-slate-300 border-slate-700 hover:bg-slate-800'
            }`}
          >
            {blockBots ? 'Shield: ON' : 'Shield: OFF'}
          </button>
        </div>

        {blockBots && (
          <div className="mt-3.5 pt-3.5 border-t border-slate-800 space-y-3">
            {onChangeFbBridgeEnabled && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 bg-[#0f172a] border border-slate-800 rounded-xl px-3.5 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-100">
                    Redirect Mode: Instant 302 vs JS Safe Bridge
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Instant 302 jumps straight to your destination URL with zero intermediate page. Turn Safe Bridge ON only for JS Referer stripping &amp; cloaking.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onChangeFbBridgeEnabled(!fbBridgeEnabled)}
                  className={`px-3 py-1.5 rounded-lg font-semibold text-[11px] border cursor-pointer whitespace-nowrap ${
                    fbBridgeEnabled
                      ? 'bg-indigo-600 text-white border-indigo-500'
                      : 'bg-emerald-700/80 text-white border-emerald-500'
                  }`}
                >
                  {fbBridgeEnabled ? 'Safe Bridge: ON' : 'Instant 302 (Default)'}
                </button>
              </div>
            )}

            {onChangeOgTitle && onChangeOgDescription && onChangeOgImage && (
              <div className={`bg-[#0f172a] border rounded-xl p-3.5 space-y-2.5 ${imageLockReason ? 'border-amber-800/70 opacity-85' : 'border-slate-800'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                    {imageLockReason ? (
                      <Lock className="w-3.5 h-3.5 text-amber-400" />
                    ) : (
                      <ImageIcon className="w-3.5 h-3.5 text-indigo-400" />
                    )}
                    <span>OpenGraph Safe Card Override (Optional)</span>
                  </div>
                  {imageLockReason && (
                    <span className="text-[10.5px] font-bold text-amber-300 bg-amber-950/60 border border-amber-800/70 px-2 py-0.5 rounded-md">
                      🔒 Locked for current link format
                    </span>
                  )}
                </div>
                {imageLockReason && (
                  <div className="text-[11px] text-amber-200 bg-amber-950/40 border border-amber-800/60 rounded-lg px-3 py-2">
                    {imageLockReason}
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Preview Title (og:title)
                    </label>
                    <input
                      type="text"
                      disabled={Boolean(imageLockReason)}
                      value={imageLockReason ? '' : ogTitle}
                      onChange={(e) => onChangeOgTitle(e.target.value)}
                      placeholder={imageLockReason ? 'Locked for Google wrapper links' : 'e.g. 2026 Lifestyle & Daily Tech Tips'}
                      className="w-full px-3 py-2 border border-slate-700 rounded-xl text-xs bg-[#0b1120] text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-400 mb-1">
                      Cover Image URL or Upload (og:image)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        disabled={Boolean(imageLockReason)}
                        value={imageLockReason ? '' : ogImage}
                        onChange={(e) => onChangeOgImage(e.target.value)}
                        placeholder={imageLockReason ? 'Locked — switch to Direct / Share.google / Translate' : 'Auto or /media/... or https://...'}
                        className="flex-1 min-w-0 font-mono-code px-3 py-2 border border-slate-700 rounded-xl text-xs bg-[#0b1120] text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                      {onUploadOgImage && (
                        <>
                          <input
                            ref={ogFileInputRef}
                            type="file"
                            accept="image/*"
                            disabled={Boolean(imageLockReason)}
                            onChange={(e) => void handleOgFileChange(e)}
                            className="hidden"
                          />
                          <button
                            type="button"
                            disabled={uploadingOg || Boolean(imageLockReason)}
                            onClick={() => ogFileInputRef.current?.click()}
                            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-slate-700 bg-slate-800/80 text-slate-200 font-semibold text-[11px] hover:bg-slate-800 cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {imageLockReason ? <Lock className="w-3.5 h-3.5" /> : <UploadCloud className="w-3.5 h-3.5" />}
                            <span>{imageLockReason ? 'Locked' : uploadingOg ? 'Uploading...' : 'Upload'}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-400 mb-1">
                    Preview Description (og:description)
                  </label>
                  <input
                    type="text"
                    disabled={Boolean(imageLockReason)}
                    value={imageLockReason ? '' : ogDescription}
                    onChange={(e) => onChangeOgDescription(e.target.value)}
                    placeholder={imageLockReason ? 'Locked for Google wrapper links' : 'e.g. Explore helpful insights, guides, and curated resources.'}
                    className="w-full px-3 py-2 border border-slate-700 rounded-xl text-xs bg-[#0b1120] text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                Custom Safe URL for Bots (Optional — leave empty to auto-serve OpenGraph card)
              </label>
              <input
                type="text"
                value={botRedirectUrl}
                onChange={(e) => onChangeBotRedirectUrl(e.target.value)}
                placeholder="https://en.wikipedia.org/wiki/Technology (optional)"
                className="w-full font-mono-code px-3 py-2 border border-slate-700 rounded-xl text-xs bg-[#0f172a] text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

