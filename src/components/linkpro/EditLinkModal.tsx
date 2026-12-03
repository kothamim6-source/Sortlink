import React, { useEffect, useState } from 'react';
import type { LinkProLink, RouteMode } from '../../linkpro/types';

interface EditLinkModalProps {
  link: LinkProLink | null;
  onClose: () => void;
  onSave: (
    linkId: string,
    updates: {
      routeMode: RouteMode;
      rawDest: string;
      rotateItem: boolean;
      campaignTag: string;
      note: string;
    }
  ) => void;
}

export const EditLinkModal: React.FC<EditLinkModalProps> = ({ link, onClose, onSave }) => {
  const [routeMode, setRouteMode] = useState<RouteMode>('live_redirect');
  const [urlRows, setUrlRows] = useState<string[]>(['']);
  const [rotateStatus, setRotateStatus] = useState<'ON' | 'OFF'>('ON');
  const [campaignTag, setCampaignTag] = useState('general');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!link) return;
    setRouteMode(link.routeMode || 'live_redirect');
    const pool =
      link.urlPool && link.urlPool.length > 0
        ? [...link.urlPool]
        : [link.destinationUrl || ''];
    setUrlRows(pool.length ? pool : ['']);
    setRotateStatus(link.rotateItem !== false ? 'ON' : 'OFF');
    setCampaignTag(link.campaignTag || 'general');
    setNote(link.note || '');
  }, [link]);

  if (!link) return null;

  const brokenSet = new Set(Array.isArray(link.brokenUrls) ? link.brokenUrls : []);
  const urlHealth = link.urlHealth || {};

  const handleRowChange = (idx: number, val: string) => {
    setUrlRows((prev) => prev.map((item, i) => (i === idx ? val : item)));
  };

  const handleRemoveRow = (idx: number) => {
    setUrlRows((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleAddRow = () => {
    setUrlRows((prev) => [...prev, '']);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = urlRows.map((u) => u.trim()).filter(Boolean);
    onSave(link.id, {
      routeMode,
      rawDest: cleaned.join(' | '),
      rotateItem: rotateStatus === 'ON',
      campaignTag,
      note,
    });
  };

  return (
    <div
      className="fixed inset-0 bg-[#0f172a]/60 flex items-center justify-center p-4 z-60 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-[22px] max-w-[560px] w-full p-6 shadow-[0_24px_60px_rgba(0,0,0,0.25)] my-auto"
      >
        <div className="flex justify-between items-center mb-3.5">
          <div>
            <h4 className="text-[17px] font-black text-[#0f172a]">
              Edit Link &amp; Replace Broken URLs
            </h4>
            {brokenSet.size > 0 && (
              <div className="text-[11px] font-bold text-[#dc2626] mt-0.5">
                ⚠ {brokenSet.size} broken URL(s) highlighted in red below — replace &amp; save.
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
          <label className="block text-xs font-bold text-[#334155] mb-1.5">Generated Link</label>
          <div className="font-mono-code font-bold text-[#6d28d9] text-xs break-all bg-[#f1f5f9] p-2.5 rounded-[10px]">
            {link.shortUrl}
          </div>
        </div>

        <div className="mb-3.5">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label className="block text-xs font-bold text-[#334155]">
              Destination URL Pool ({urlRows.length} URL{urlRows.length > 1 ? 's' : ''}) *
            </label>
            <button
              type="button"
              onClick={handleAddRow}
              className="px-2.5 py-1 rounded-lg border border-[#ddd6fe] bg-[#f5f3ff] text-[#6d28d9] font-extrabold text-[11px] cursor-pointer hover:bg-[#ede9fe]"
            >
              + Add Backup URL
            </button>
          </div>

          <div className="space-y-2 max-h-[230px] overflow-y-auto pr-1">
            {urlRows.map((rowUrl, idx) => {
              const trimmed = rowUrl.trim();
              const isBroken = brokenSet.has(trimmed);
              const health = urlHealth[trimmed];
              const isHealthy = !isBroken && health?.status === 'healthy';

              return (
                <div
                  key={idx}
                  className={`rounded-xl border p-2.5 ${
                    isBroken
                      ? 'bg-[#fef2f2] border-[#fca5a5]'
                      : isHealthy
                      ? 'bg-[#f0fdf4]/70 border-[#bbf7d0]'
                      : 'bg-[#f8fafc] border-[#e2e8f0]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10.5px] font-extrabold text-[#475569]">
                        URL #{idx + 1}
                      </span>
                      {isBroken && (
                        <span className="bg-[#dc2626] text-white px-2 py-0.5 rounded-full text-[9.5px] font-extrabold">
                          BROKEN: {health?.reason || 'Unreachable'}
                        </span>
                      )}
                      {isHealthy && (
                        <span className="bg-[#059669] text-white px-2 py-0.5 rounded-full text-[9.5px] font-extrabold">
                          OK ({health?.reason || 'Healthy'})
                        </span>
                      )}
                    </div>
                    {urlRows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(idx)}
                        className="text-[10.5px] font-bold text-[#dc2626] hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    required={idx === 0}
                    value={rowUrl}
                    onChange={(e) => handleRowChange(idx, e.target.value)}
                    placeholder="https://your-working-destination.com/offer"
                    className={`w-full font-mono-code px-3 py-2 border rounded-lg text-[12.5px] bg-white text-[#0f172a] outline-none ${
                      isBroken
                        ? 'border-[#f87171] focus:border-[#dc2626]'
                        : 'border-[#cbd5e1] focus:border-[#7c3aed]'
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
            className="px-[18px] py-2 rounded-xl font-extrabold text-[13px] text-white bg-gradient-to-r from-[#a855f7] via-[#ec4899] to-[#f97316] shadow-[0_6px_16px_rgba(168,85,247,0.25)] hover:opacity-95 cursor-pointer"
          >
            Save &amp; Clear Fixed URLs
          </button>
        </div>
      </form>
    </div>
  );
};
