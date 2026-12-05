import React, { useEffect, useState } from 'react';
import { parseMultiUrls } from '../../linkpro/storage';
import type { LinkProLink, RouteMode } from '../../linkpro/types';

interface UrlRowItem {
  key: string;
  url: string;
  originalUrl: string;
  originalIndex: number;
}

interface EditLinkModalProps {
  link: LinkProLink | null;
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
    }
  ) => void | Promise<void>;
}

export const EditLinkModal: React.FC<EditLinkModalProps> = ({
  link,
  onClose,
  onCheckHealth,
  onSave,
}) => {
  const [routeMode, setRouteMode] = useState<RouteMode>('live_redirect');
  const [urlRows, setUrlRows] = useState<UrlRowItem[]>([]);
  const [rotateStatus, setRotateStatus] = useState<'ON' | 'OFF'>('ON');
  const [campaignTag, setCampaignTag] = useState('general');
  const [note, setNote] = useState('');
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
    const mapped: UrlRowItem[] = (pool.length ? pool : ['']).map((u, idx) => ({
      key: `${link.id}_${idx}_${u.slice(0, 16)}`,
      url: u,
      originalUrl: u,
      originalIndex: idx + 1,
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

  const handleRowChange = (rowKey: string, val: string) => {
    setUrlRows((prev) => prev.map((item) => (item.key === rowKey ? { ...item, url: val } : item)));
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
    const cleaned = urlRows.map((r) => r.url.trim()).filter(Boolean);
    if (!cleaned.length) return;
    setSaving(true);
    try {
      await onSave(link.id, {
        routeMode,
        rawDest: cleaned.join(' | '),
        rotateItem: rotateStatus === 'ON',
        campaignTag,
        note,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-[#0f172a]/60 flex items-center justify-center p-4 z-60 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bg-white rounded-[22px] max-w-[680px] w-full p-6 shadow-[0_24px_60px_rgba(0,0,0,0.25)] my-auto"
      >
        <div className="flex justify-between items-start gap-3 mb-3.5">
          <div>
            <h4 className="text-[17px] font-black text-[#0f172a]">
              Edit Smart Link &amp; Fix Broken / Disabled URLs
            </h4>
            {activeBrokenCount > 0 ? (
              <div className="text-[11.5px] font-bold text-[#dc2626] mt-0.5">
                ⚠ {activeBrokenCount} broken/disabled URL(s) marked in RED below — Delete or replace
                with a new URL, then click Save.
              </div>
            ) : (
              <div className="text-[11.5px] font-semibold text-[#64748b] mt-0.5">
                Manage destination URLs, delete bad links, or add new backup links below.
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1.5 rounded-lg border border-[#cbd5e1] bg-white text-[#1e293b] font-bold text-[11px] hover:bg-[#f1f5f9] cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="mb-3">
          <label className="block text-xs font-bold text-[#334155] mb-1">
            Generated Smart Link (Fixed — does not change when editing)
          </label>
          <div className="font-mono-code font-bold text-[#6d28d9] text-xs break-all bg-[#f1f5f9] p-2.5 rounded-[10px] border border-[#e2e8f0]">
            {link.shortUrl}
          </div>
        </div>

        <div className="mb-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold text-[#334155]">
                URL Pool ({urlRows.length}):
              </span>
              {activeHealthyCount > 0 && (
                <span className="bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0] px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                  ✓ {activeHealthyCount} Healthy
                </span>
              )}
              {activeBrokenCount > 0 && (
                <span className="bg-[#fef2f2] text-[#dc2626] border border-[#fca5a5] px-2 py-0.5 rounded-full text-[10px] font-extrabold">
                  ✕ {activeBrokenCount} Broken (Red)
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {onCheckHealth && (
                <button
                  type="button"
                  disabled={checking}
                  onClick={() => void handleCheckInsideModal()}
                  className="px-2.5 py-1 rounded-lg border border-[#bae6fd] bg-[#f0f9ff] text-[#0369a1] font-extrabold text-[11px] cursor-pointer hover:bg-[#e0f2fe] disabled:opacity-60"
                >
                  {checking ? 'Checking...' : '🔍 Check Health'}
                </button>
              )}
              {activeBrokenCount > 0 && (
                <button
                  type="button"
                  onClick={handleDeleteAllBroken}
                  className="px-2.5 py-1 rounded-lg border border-[#fca5a5] bg-[#dc2626] text-white font-extrabold text-[11px] cursor-pointer hover:opacity-90"
                >
                  🗑 Delete All Broken ({activeBrokenCount})
                </button>
              )}
              <button
                type="button"
                onClick={handleAddRow}
                className="px-2.5 py-1 rounded-lg border border-[#ddd6fe] bg-[#f5f3ff] text-[#6d28d9] font-extrabold text-[11px] cursor-pointer hover:bg-[#ede9fe]"
              >
                + Add URL
              </button>
              <button
                type="button"
                onClick={() => setShowBulkAdd((v) => !v)}
                className="px-2.5 py-1 rounded-lg border border-[#cbd5e1] bg-white text-[#334155] font-extrabold text-[11px] cursor-pointer hover:bg-[#f8fafc]"
              >
                + Paste Many
              </button>
            </div>
          </div>

          {showBulkAdd && (
            <div className="mb-2.5 p-3 rounded-xl border border-[#ddd6fe] bg-[#f5f3ff]/60">
              <label className="block text-[11px] font-bold text-[#5b21b6] mb-1">
                Paste multiple replacement/new URLs (one per line or space/comma separated):
              </label>
              <textarea
                rows={3}
                value={bulkAppendText}
                onChange={(e) => setBulkAppendText(e.target.value)}
                placeholder={'https://new-link-1.com\nhttps://new-link-2.com'}
                className="w-full font-mono-code px-3 py-2 border border-[#cbd5e1] rounded-lg text-xs bg-white text-[#0f172a] outline-none focus:border-[#7c3aed] mb-2"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBulkAdd(false)}
                  className="px-2.5 py-1 rounded-lg border border-[#cbd5e1] bg-white text-xs font-bold text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAppendBulk}
                  className="px-3 py-1 rounded-lg bg-[#7c3aed] text-white text-xs font-extrabold cursor-pointer"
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

              return (
                <div
                  key={row.key}
                  className={`rounded-xl p-2.5 transition-colors ${
                    isBroken
                      ? 'bg-[#fef2f2] border-2 border-[#ef4444] shadow-[0_2px_10px_rgba(239,68,68,0.12)]'
                      : wasReplacedFromBroken
                      ? 'bg-[#fffbeb] border-2 border-[#f59e0b]'
                      : isHealthy
                      ? 'bg-[#f0fdf4]/70 border border-[#bbf7d0]'
                      : 'bg-[#f8fafc] border border-[#e2e8f0]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[10.5px] font-extrabold ${
                          isBroken ? 'text-[#dc2626]' : 'text-[#475569]'
                        }`}
                      >
                        URL #{row.originalIndex}
                      </span>
                      {isBroken && (
                        <span className="bg-[#dc2626] text-white px-2 py-0.5 rounded-full text-[9.5px] font-extrabold">
                          ✕ BROKEN / DISABLED: {health?.reason || 'Unreachable'}
                        </span>
                      )}
                      {wasReplacedFromBroken && (
                        <span className="bg-[#d97706] text-white px-2 py-0.5 rounded-full text-[9.5px] font-extrabold">
                          REPLACED — Click Save to verify
                        </span>
                      )}
                      {isHealthy && (
                        <span className="bg-[#059669] text-white px-2 py-0.5 rounded-full text-[9.5px] font-extrabold">
                          ✓ OK ({health?.reason || 'Healthy'})
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveRow(row.key)}
                      className={`px-2 py-0.5 rounded-md text-[10.5px] font-extrabold cursor-pointer ${
                        isBroken
                          ? 'bg-[#dc2626] text-white hover:opacity-90'
                          : 'bg-[#fee2e2] text-[#dc2626] hover:bg-[#fecaca]'
                      }`}
                    >
                      {urlRows.length <= 1 ? 'Clear' : 'Delete'}
                    </button>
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
                    className={`w-full font-mono-code px-3 py-2 border rounded-lg text-[12.5px] bg-white outline-none ${
                      isBroken
                        ? 'border-[#ef4444] text-[#b91c1c] font-bold focus:border-[#dc2626]'
                        : 'border-[#cbd5e1] text-[#0f172a] focus:border-[#7c3aed]'
                    }`}
                  />
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1.5">Redirect Mode</label>
            <select
              value={routeMode}
              onChange={(e) => setRouteMode(e.target.value as RouteMode)}
              className="w-full px-3.5 py-2.5 border border-[#cbd5e1] rounded-xl text-[13px] bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white"
            >
              <option value="live_redirect">Live Redirect Link (No 404)</option>
              <option value="live_redirect_tag">Live Redirect + Click Tag</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1.5">Rotate Status</label>
            <select
              value={rotateStatus}
              onChange={(e) => setRotateStatus(e.target.value as 'ON' | 'OFF')}
              className="w-full px-3.5 py-2.5 border border-[#cbd5e1] rounded-xl text-[13px] bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white"
            >
              <option value="ON">ROTATING ON</option>
              <option value="OFF">ROTATING OFF</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1.5">Campaign Tag</label>
            <input
              type="text"
              value={campaignTag}
              onChange={(e) => setCampaignTag(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-[#cbd5e1] rounded-xl text-[13px] bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#334155] mb-1.5">Note</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-[#cbd5e1] rounded-xl text-[13px] bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-[#cbd5e1] bg-white text-[#1e293b] font-bold text-[11px] hover:bg-[#f1f5f9] cursor-pointer"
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
