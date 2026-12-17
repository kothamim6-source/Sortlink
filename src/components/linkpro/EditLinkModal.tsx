import React, { useEffect, useState } from 'react';
import {
  doesLinkFormatSupportCustomImage,
  getDomainFormatBadgeLabel,
  parseMultiUrls,
} from '../../linkpro/storage';
import type {
  DeviceRedirectRules,
  GeoRedirectRule,
  LinkProCustomDomain,
  LinkProLink,
  RouteMode,
  UtmConfig,
} from '../../linkpro/types';
import { DEFAULT_UTM_CONFIG, TargetingRulesPanel } from './TargetingRulesPanel';

interface UrlRowItem {
  key: string;
  url: string;
  originalUrl: string;
  originalIndex: number;
  weight: number;
}

interface EditLinkModalProps {
  link: LinkProLink | null;
  customDomains: LinkProCustomDomain[];
  disallowHostDomain?: boolean;
  onClose: () => void;
  onCheckHealth?: (linkId: string) => void | Promise<void>;
  onSave: (
    linkId: string,
    updates: {
      routeMode: RouteMode;
      rawDest: string;
      rotateItem: boolean;
      campaignTag: string;
      note: string;
      customDomain: string;
      urlWeights: Record<string, number>;
      geoRules: GeoRedirectRule[];
      deviceRules: DeviceRedirectRules;
      blockBots: boolean;
      fbBridgeEnabled: boolean;
      inAppBreakout: boolean;
      utmConfig: UtmConfig;
      botRedirectUrl: string;
      ogTitle: string;
      ogDescription: string;
      ogImage: string;
    }
  ) => void | Promise<void>;
  onUploadImage?: (file: File) => Promise<string | null>;
}

export const EditLinkModal: React.FC<EditLinkModalProps> = ({
  link,
  customDomains,
  disallowHostDomain = true,
  onClose,
  onCheckHealth,
  onSave,
  onUploadImage,
}) => {
  const [routeMode, setRouteMode] = useState<RouteMode>('live_redirect');
  const [urlRows, setUrlRows] = useState<UrlRowItem[]>([]);
  const [rotateStatus, setRotateStatus] = useState<'ON' | 'OFF'>('ON');
  const [campaignTag, setCampaignTag] = useState('general');
  const [note, setNote] = useState('');
  const [selectedDomain, setSelectedDomain] = useState('');
  const [geoRules, setGeoRules] = useState<GeoRedirectRule[]>([]);
  const [deviceRules, setDeviceRules] = useState<DeviceRedirectRules>({});
  const [blockBots, setBlockBots] = useState(false);
  const [fbBridgeEnabled, setFbBridgeEnabled] = useState(true);
  const [inAppBreakout, setInAppBreakout] = useState(false);
  const [utmConfig, setUtmConfig] = useState<UtmConfig>(DEFAULT_UTM_CONFIG);
  const [botRedirectUrl, setBotRedirectUrl] = useState('');
  const [ogTitle, setOgTitle] = useState('');
  const [ogDescription, setOgDescription] = useState('');
  const [ogImage, setOgImage] = useState('');
  const [showTargeting, setShowTargeting] = useState(false);
  const [showBulkAdd, setShowBulkAdd] = useState(false);
  const [bulkAppendText, setBulkAppendText] = useState('');
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!link) return;
    setRouteMode(link.routeMode || 'live_redirect');
    const pool =
      link.urlPool && link.urlPool.length > 0
        ? [...link.urlPool]
        : [link.destinationUrl || ''];
    const brokenLookup = new Set(Array.isArray(link.brokenUrls) ? link.brokenUrls : []);
    const savedWeights = link.urlWeights && typeof link.urlWeights === 'object' ? link.urlWeights : {};
    const defaultWeight = Math.max(1, Math.round(100 / Math.max(1, pool.length)));
    const mapped: UrlRowItem[] = (pool.length ? pool : ['']).map((u, idx) => ({
      key: `${link.id}_${idx}_${u.slice(0, 16)}`,
      url: u,
      originalUrl: u,
      originalIndex: idx + 1,
      weight:
        typeof savedWeights[u] === 'number' && savedWeights[u] > 0
          ? savedWeights[u]
          : defaultWeight,
    }));
    // Surface broken/disabled links at the top so they are immediately visible for delete/replace
    mapped.sort((a, b) => {
      const aBroken = brokenLookup.has(a.url.trim()) ? 0 : 1;
      const bBroken = brokenLookup.has(b.url.trim()) ? 0 : 1;
      return aBroken - bBroken || a.originalIndex - b.originalIndex;
    });
    setUrlRows(mapped);
    setRotateStatus(link.rotateItem !== false ? 'ON' : 'OFF');
    setCampaignTag(link.campaignTag || 'general');
    setNote(link.note || '');
    setSelectedDomain(link.customDomain || '');
    const initGeo = Array.isArray(link.geoRules) ? link.geoRules : [];
    const initDev = link.deviceRules && typeof link.deviceRules === 'object' ? link.deviceRules : {};
    const initBots = Boolean(link.blockBots);
    const initBreakout = Boolean(link.inAppBreakout);
    const initUtm: UtmConfig = link.utmConfig
      ? {
          enabled: Boolean(link.utmConfig.enabled),
          utmSource: link.utmConfig.utmSource || '',
          utmMedium: link.utmConfig.utmMedium || '',
          utmCampaign: link.utmConfig.utmCampaign || '',
          utmContent: link.utmConfig.utmContent || '',
          utmTerm: link.utmConfig.utmTerm || '',
        }
      : { ...DEFAULT_UTM_CONFIG };
    setGeoRules(initGeo);
    setDeviceRules(initDev);
    setBlockBots(initBots);
    setFbBridgeEnabled(Boolean(link.fbBridgeEnabled));
    setInAppBreakout(initBreakout);
    setUtmConfig(initUtm);
    setBotRedirectUrl(link.botRedirectUrl || '');
    setOgTitle(link.ogTitle || '');
    setOgDescription(link.ogDescription || '');
    setOgImage(link.ogImage || '');
    setShowTargeting(
      initGeo.length > 0 ||
        Object.keys(initDev).length > 0 ||
        initBots ||
        initBreakout ||
        initUtm.enabled
    );
    setShowBulkAdd(false);
    setBulkAppendText('');
  }, [link]);

  if (!link) return null;

  const brokenSet = new Set(Array.isArray(link.brokenUrls) ? link.brokenUrls : []);
  const urlHealth = link.urlHealth || {};

  const activeBrokenCount = urlRows.filter((r) => brokenSet.has(r.url.trim())).length;
  const activeHealthyCount = urlRows.filter((r) => {
    const t = r.url.trim();
    return t && !brokenSet.has(t) && urlHealth[t]?.status === 'healthy';
  }).length;

  const urlClickStats = link.urlClickStats || {};
  const totalRowWeight = urlRows.reduce(
    (sum, r) => (r.url.trim() ? sum + Math.max(1, Number(r.weight) || 1) : sum),
    0
  );
  const totalRecordedPoolClicks = Object.values(urlClickStats).reduce(
    (sum, v) => sum + (Number(v) || 0),
    0
  );

  const handleRowChange = (rowKey: string, val: string) => {
    setUrlRows((prev) => prev.map((item) => (item.key === rowKey ? { ...item, url: val } : item)));
  };

  const handleRowWeightChange = (rowKey: string, val: number) => {
    const cleanW = Math.min(1000, Math.max(1, Number.isFinite(val) ? Math.round(val) : 1));
    setUrlRows((prev) =>
      prev.map((item) => (item.key === rowKey ? { ...item, weight: cleanW } : item))
    );
  };

  const handleEqualizeWeights = () => {
    setUrlRows((prev) => {
      const count = Math.max(1, prev.length);
      const base = Math.max(1, Math.floor(100 / count));
      let rem = Math.max(0, 100 - base * count);
      return prev.map((item) => {
        const extra = rem > 0 ? 1 : 0;
        if (rem > 0) rem -= 1;
        return { ...item, weight: base + extra };
      });
    });
  };

  const handleRemoveRow = (rowKey: string) => {
    setUrlRows((prev) => {
      if (prev.length <= 1) {
        return prev.map((item) => (item.key === rowKey ? { ...item, url: '' } : item));
      }
      return prev.filter((item) => item.key !== rowKey);
    });
  };

  const handleDeleteAllBroken = () => {
    setUrlRows((prev) => {
      const kept = prev.filter((item) => !brokenSet.has(item.url.trim()));
      if (kept.length > 0) return kept;
      return [
        {
          key: `new_${Date.now()}`,
          url: '',
          originalUrl: '',
          originalIndex: 1,
          weight: 100,
        },
      ];
    });
  };

  const handleAddRow = () => {
    setUrlRows((prev) => [
      {
        key: `add_${Date.now()}_${prev.length}`,
        url: '',
        originalUrl: '',
        originalIndex: prev.length + 1,
        weight: Math.max(1, Math.round(100 / Math.max(1, prev.length + 1))),
      },
      ...prev,
    ]);
  };

  const handleAppendBulk = () => {
    const parsed = parseMultiUrls(bulkAppendText);
    if (!parsed.length) return;
    setUrlRows((prev) => {
      const existing = new Set(prev.map((r) => r.url.trim()).filter(Boolean));
      const additions: UrlRowItem[] = [];
      let nextIdx = prev.length + 1;
      for (const u of parsed) {
        if (!existing.has(u)) {
          existing.add(u);
          additions.push({
            key: `bulk_${Date.now()}_${nextIdx}`,
            url: u,
            originalUrl: '',
            originalIndex: nextIdx++,
            weight: 50,
          });
        }
      }
      const cleanedPrev = prev.filter((r) => r.url.trim() !== '');
      return [...cleanedPrev, ...additions];
    });
    setBulkAppendText('');
    setShowBulkAdd(false);
  };

  const handleCheckInsideModal = async () => {
    if (!onCheckHealth || checking) return;
    setChecking(true);
    try {
      await onCheckHealth(link.id);
    } finally {
      setChecking(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const validRows = urlRows.filter((r) => r.url.trim() !== '');
    const cleaned = validRows.map((r) => r.url.trim());
    if (!cleaned.length) return;

    const weightsPayload: Record<string, number> = {};
    if (validRows.length > 1) {
      for (const r of validRows) {
        weightsPayload[r.url.trim()] = Math.max(1, Math.round(r.weight || 1));
      }
    }

    setSaving(true);
    try {
      await onSave(link.id, {
        routeMode,
        rawDest: cleaned.join(' | '),
        rotateItem: rotateStatus === 'ON',
        campaignTag,
        note,
        customDomain: selectedDomain,
        urlWeights: weightsPayload,
        geoRules,
        deviceRules,
        blockBots,
        fbBridgeEnabled,
        inAppBreakout,
        utmConfig,
        botRedirectUrl,
        ogTitle,
        ogDescription,
        ogImage,
      });
    } finally {
      setSaving(false);
    }
  };

  const deviceRuleCount = Object.values(deviceRules).filter((v) => Boolean(v && v.trim())).length;

  return (
    <div
      className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-60 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-[#0f172a] border border-slate-800 rounded-[22px] max-w-[760px] w-full p-6 shadow-[0_24px_60px_rgba(0,0,0,0.65)] my-auto max-h-[92vh] overflow-y-auto text-slate-100"
      >
        <div className="flex justify-between items-start gap-3 mb-3.5">
          <div>
            <h4 className="text-[17px] font-black text-slate-50">
              Edit Smart Link &amp; Fix Broken / Disabled URLs
            </h4>
            {activeBrokenCount > 0 ? (
              <div className="text-[11.5px] font-bold text-red-400 mt-0.5">
                ⚠ {activeBrokenCount} broken/disabled URL(s) marked in RED below — Delete or replace
                with a new URL, then click Save.
              </div>
            ) : (
              <div className="text-[11.5px] font-semibold text-slate-400 mt-0.5">
                Manage destination URLs, delete bad links, or add new backup links below.
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 font-bold text-[11px] hover:bg-slate-800 cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="mb-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-7">
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Generated Smart Link (Fixed slug — never breaks when editing)
            </label>
            <div className="font-mono-code font-bold text-emerald-300 text-xs break-all bg-[#0b1120] p-2.5 rounded-[10px] border border-slate-800 space-y-1">
              <div className="text-indigo-300">✨ Active: {link.shortUrl}</div>
              {link.shareGoogleUrl && link.shareGoogleUrl !== link.shortUrl && (
                <div className="text-[10.5px] text-teal-300">
                  🔗 Share.google: {link.shareGoogleUrl}
                </div>
              )}
              {link.translateAutoUrl && link.translateAutoUrl !== link.shortUrl && (
                <div className="text-[10.5px] text-sky-300">
                  🌐 Translate (sl=auto): {link.translateAutoUrl}
                </div>
              )}
              {link.translateUrl && link.translateUrl !== link.shortUrl && (
                <div className="text-[10.5px] text-sky-300">
                  🌐 Translate (?u=): {link.translateUrl}
                </div>
              )}
              {link.searchAppUrl && link.searchAppUrl !== link.shortUrl && (
                <div className="text-[10.5px] text-purple-300">
                  🔍 Search.app: {link.searchAppUrl}
                </div>
              )}
              {link.googleUrl && link.googleUrl !== link.shortUrl && (
                <div className="text-[10.5px] text-amber-300">
                  🔗 Google Redirect: {link.googleUrl}
                </div>
              )}
              <div>⚡ Direct (FB Fast): {link.directUrl || link.shortUrl}</div>
            </div>
          </div>
          <div className="sm:col-span-5">
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Custom Domain (Team Shared)
            </label>
            <select
              value={selectedDomain}
              onChange={(e) => setSelectedDomain(e.target.value)}
              className="w-full px-3 py-2.5 border border-slate-700 rounded-[10px] text-xs font-bold bg-[#0b1120] text-slate-100 outline-none focus:border-indigo-500"
            >
              {!disallowHostDomain && <option value="">Default Server Domain</option>}
              {disallowHostDomain && !selectedDomain && (
                <option value="">Select a Custom Domain</option>
              )}
              {customDomains.map((dom) => {
                const hostVal = dom.effectiveDomain || dom.domain;
                return (
                  <option key={dom.id} value={hostVal}>
                    🌐 {hostVal}
                    {dom.dailySubdomainEnabled ? ' [Daily Auto]' : ''}
                    {dom.isGlobal ? ' [Global]' : ''}
                    {dom.isDefault ? ' (Default)' : ''}
                  </option>
                );
              })}
              {selectedDomain &&
                !customDomains.some(
                  (d) =>
                    (d.effectiveDomain || d.domain).toLowerCase() === selectedDomain.toLowerCase()
                ) && <option value={selectedDomain}>🌐 {selectedDomain} (Saved Subdomain)</option>}
            </select>
          </div>
        </div>

        <div className="mb-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold text-slate-300">
                URL Pool ({urlRows.length}):
              </span>
              {activeHealthyCount > 0 && (
                <span className="bg-emerald-950/60 text-emerald-300 border border-emerald-800/70 px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                  ✓ {activeHealthyCount} Healthy
                </span>
              )}
              {activeBrokenCount > 0 && (
                <span className="bg-red-950/60 text-red-300 border border-red-800/70 px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                  ✕ {activeBrokenCount} Broken (Red)
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {urlRows.length >= 2 && (
                <button
                  type="button"
                  onClick={handleEqualizeWeights}
                  className="px-2.5 py-1 rounded-lg border border-purple-800/70 bg-purple-950/60 text-purple-300 font-extrabold text-[11px] cursor-pointer hover:bg-purple-950"
                >
                  ⚖️ Equal Split
                </button>
              )}
              {onCheckHealth && (
                <button
                  type="button"
                  disabled={checking}
                  onClick={() => void handleCheckInsideModal()}
                  className="px-2.5 py-1 rounded-lg border border-sky-800/70 bg-sky-950/60 text-sky-300 font-extrabold text-[11px] cursor-pointer hover:bg-sky-950 disabled:opacity-60"
                >
                  {checking ? 'Checking...' : '🔍 Check Health'}
                </button>
              )}
              {activeBrokenCount > 0 && (
                <button
                  type="button"
                  onClick={handleDeleteAllBroken}
                  className="px-2.5 py-1 rounded-lg border border-red-500/70 bg-red-600 text-white font-extrabold text-[11px] cursor-pointer hover:bg-red-500"
                >
                  🗑 Delete All Broken ({activeBrokenCount})
                </button>
              )}
              <button
                type="button"
                onClick={handleAddRow}
                className="px-2.5 py-1 rounded-lg border border-indigo-800/70 bg-indigo-950/60 text-indigo-300 font-extrabold text-[11px] cursor-pointer hover:bg-indigo-950"
              >
                + Add URL
              </button>
              <button
                type="button"
                onClick={() => setShowBulkAdd((v) => !v)}
                className="px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 font-extrabold text-[11px] cursor-pointer hover:bg-slate-800"
              >
                + Paste Many
              </button>
            </div>
          </div>

          {showBulkAdd && (
            <div className="mb-2.5 p-3 rounded-xl border border-indigo-800/60 bg-[#0b1120]">
              <label className="block text-[11px] font-bold text-indigo-300 mb-1">
                Paste multiple replacement/new URLs (one per line or space/comma separated):
              </label>
              <textarea
                rows={3}
                value={bulkAppendText}
                onChange={(e) => setBulkAppendText(e.target.value)}
                placeholder={'https://new-link-1.com\nhttps://new-link-2.com'}
                className="w-full font-mono-code px-3 py-2 border border-slate-700 rounded-lg text-xs bg-[#0f172a] text-slate-100 placeholder:text-slate-500 outline-none focus:border-indigo-500 mb-2"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBulkAdd(false)}
                  className="px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800/80 text-xs font-bold text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAppendBulk}
                  className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  Add to Pool
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
            {urlRows.map((row, idx) => {
              const trimmed = row.url.trim();
              const isBroken = brokenSet.has(trimmed);
              const wasReplacedFromBroken =
                !isBroken &&
                row.originalUrl !== '' &&
                brokenSet.has(row.originalUrl) &&
                trimmed !== row.originalUrl;
              const health = urlHealth[trimmed];
              const isHealthy = !isBroken && health?.status === 'healthy';
              const rowClicks = trimmed ? Number(urlClickStats[trimmed] || 0) : 0;
              const rowClickPct =
                totalRecordedPoolClicks > 0
                  ? Math.round((rowClicks / totalRecordedPoolClicks) * 100)
                  : 0;
              const weightSharePct =
                totalRowWeight > 0 && trimmed
                  ? Math.round((Math.max(1, row.weight || 1) / totalRowWeight) * 100)
                  : 0;

              return (
                <div
                  key={row.key}
                  className={`rounded-xl p-2.5 transition-colors ${
                    isBroken
                      ? 'bg-red-950/55 border-2 border-red-500 shadow-[0_2px_12px_rgba(239,68,68,0.2)]'
                      : wasReplacedFromBroken
                      ? 'bg-amber-950/50 border-2 border-amber-500'
                      : isHealthy
                      ? 'bg-emerald-950/40 border border-emerald-800/70'
                      : 'bg-[#0b1120] border border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[10.5px] font-extrabold ${
                          isBroken ? 'text-red-300' : 'text-slate-400'
                        }`}
                      >
                        URL #{row.originalIndex}
                      </span>
                      {rowClicks > 0 && (
                        <span className="bg-indigo-950/70 text-indigo-300 border border-indigo-800/70 px-2 py-0.5 rounded-full text-[9.5px] font-extrabold">
                          📊 {rowClicks} click(s) ({rowClickPct}%)
                        </span>
                      )}
                      {isBroken && (
                        <span className="bg-red-600 text-white px-2 py-0.5 rounded-full text-[9.5px] font-extrabold">
                          ✕ BROKEN / DISABLED: {health?.reason || 'Unreachable'}
                        </span>
                      )}
                      {wasReplacedFromBroken && (
                        <span className="bg-amber-600 text-white px-2 py-0.5 rounded-full text-[9.5px] font-extrabold">
                          REPLACED — Click Save to verify
                        </span>
                      )}
                      {isHealthy && (
                        <span className="bg-emerald-600 text-white px-2 py-0.5 rounded-full text-[9.5px] font-extrabold">
                          ✓ OK ({health?.reason || 'Healthy'})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {urlRows.length >= 2 && (
                        <label className="inline-flex items-center gap-1 bg-[#0f172a] border border-purple-800/70 rounded-lg px-2 py-0.5 text-[10px] font-extrabold text-purple-300">
                          <span>⚖️ Weight:</span>
                          <input
                            type="number"
                            min={1}
                            max={1000}
                            value={row.weight}
                            onChange={(e) =>
                              handleRowWeightChange(row.key, Number.parseInt(e.target.value, 10))
                            }
                            className="w-12 text-center font-black text-purple-200 outline-none bg-transparent"
                          />
                          <span className="text-purple-400">({weightSharePct}%)</span>
                        </label>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(row.key)}
                        className={`px-2 py-0.5 rounded-md text-[10.5px] font-extrabold cursor-pointer ${
                          isBroken
                            ? 'bg-red-600 text-white hover:bg-red-500'
                            : 'bg-red-950/60 text-red-300 border border-red-800/70 hover:bg-red-950'
                        }`}
                      >
                        {urlRows.length <= 1 ? 'Clear' : 'Delete'}
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    required={idx === 0}
                    value={row.url}
                    onChange={(e) => handleRowChange(row.key, e.target.value)}
                    placeholder={
                      isBroken
                        ? 'Replace broken URL with a working link or click Delete'
                        : 'https://your-working-destination.com/offer'
                    }
                    className={`w-full font-mono-code px-3 py-2 border rounded-lg text-[12.5px] bg-[#0f172a] outline-none ${
                      isBroken
                        ? 'border-red-500 text-red-300 font-bold focus:border-red-400'
                        : 'border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-indigo-500'
                    }`}
                  />
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">Redirect Mode</label>
            <select
              value={routeMode}
              onChange={(e) => setRouteMode(e.target.value as RouteMode)}
              className="w-full px-3.5 py-2.5 border border-slate-700 rounded-xl text-[13px] bg-[#0b1120] text-slate-100 outline-none focus:border-indigo-500"
            >
              <option value="live_redirect">Live Redirect Link (No 404)</option>
              <option value="live_redirect_tag">Live Redirect + Click Tag</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">Rotate Status</label>
            <select
              value={rotateStatus}
              onChange={(e) => setRotateStatus(e.target.value as 'ON' | 'OFF')}
              className="w-full px-3.5 py-2.5 border border-slate-700 rounded-xl text-[13px] bg-[#0b1120] text-slate-100 outline-none focus:border-indigo-500"
            >
              <option value="ON">ROTATING ON</option>
              <option value="OFF">ROTATING OFF</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">Campaign Tag</label>
            <input
              type="text"
              value={campaignTag}
              onChange={(e) => setCampaignTag(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-slate-700 rounded-xl text-[13px] bg-[#0b1120] text-slate-100 outline-none focus:border-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">Note</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-slate-700 rounded-xl text-[13px] bg-[#0b1120] text-slate-100 outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        <div className="mb-4">
          <button
            type="button"
            onClick={() => setShowTargeting((v) => !v)}
            className="w-full flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl border border-slate-700 bg-[#0b1120] text-slate-200 font-semibold text-xs cursor-pointer hover:bg-slate-800/80 transition-colors"
          >
            <span>
              Geo, Device, Breakout, Auto UTM &amp; Bot Shield
              {(geoRules.length > 0 ||
                deviceRuleCount > 0 ||
                blockBots ||
                inAppBreakout ||
                utmConfig.enabled) &&
                ` (${geoRules.length} Geo · ${deviceRuleCount} Device${
                  inAppBreakout ? ' · Breakout ON' : ''
                }${utmConfig.enabled ? ' · UTM ON' : ''}${
                  blockBots ? ' · Shield ON' : ''
                })`}
            </span>
            <span className="text-slate-400">{showTargeting ? 'Hide Rules' : 'Configure Rules'}</span>
          </button>

          {showTargeting && (() => {
            const editDomRec = customDomains.find(
              (d) => (d.effectiveDomain || d.domain) === (selectedDomain || link.customDomain)
            );
            const editFmt = link.domainFormat || link.linkFormat || editDomRec?.linkFormat || 'direct';
            const editImgLockReason = doesLinkFormatSupportCustomImage(editFmt)
              ? ''
              : `Image is locked for ${getDomainFormatBadgeLabel(editFmt)} links (Google shows a Redirect Notice page and hides custom images on this format).`;
            return (
              <div className="mt-3">
                <TargetingRulesPanel
                  geoRules={geoRules}
                  onChangeGeoRules={setGeoRules}
                  deviceRules={deviceRules}
                  onChangeDeviceRules={setDeviceRules}
                  blockBots={blockBots}
                  onChangeBlockBots={setBlockBots}
                  fbBridgeEnabled={fbBridgeEnabled}
                  onChangeFbBridgeEnabled={setFbBridgeEnabled}
                  inAppBreakout={inAppBreakout}
                  onChangeInAppBreakout={setInAppBreakout}
                  utmConfig={utmConfig}
                  onChangeUtmConfig={setUtmConfig}
                  botRedirectUrl={botRedirectUrl}
                  onChangeBotRedirectUrl={setBotRedirectUrl}
                  ogTitle={ogTitle}
                  onChangeOgTitle={setOgTitle}
                  ogDescription={ogDescription}
                  onChangeOgDescription={setOgDescription}
                  ogImage={ogImage}
                  onChangeOgImage={setOgImage}
                  onUploadOgImage={onUploadImage}
                  imageLockReason={editImgLockReason}
                  brokenUrls={link.brokenUrls}
                  urlHealth={link.urlHealth}
                />
              </div>
            );
          })()}
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800/80 text-slate-200 font-bold text-[11px] hover:bg-slate-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-[18px] py-2 rounded-xl font-extrabold text-[13px] text-white bg-gradient-to-r from-[#a855f7] via-[#ec4899] to-[#f97316] shadow-[0_6px_16px_rgba(168,85,247,0.25)] hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Verifying & Saving...' : 'Save & Verify URLs'}
          </button>
        </div>
      </form>
    </div>
  );
};
