import React, { useState } from 'react';
import { daysLeft, fmtDate } from '../../linkpro/storage';
import type { LinkProUser } from '../../linkpro/types';

interface PlansTabProps {
  user: LinkProUser;
  onRedeemCode: (codeStr: string) => Promise<boolean>;
}

export const PlansTab: React.FC<PlansTabProps> = ({ user, onRedeemCode }) => {
  const [codeInput, setCodeInput] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const dLeft = daysLeft(user.planExpiresAt);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim() || redeeming) return;
    setRedeeming(true);
    try {
      const ok = await onRedeemCode(codeInput);
      if (ok) {
        setCodeInput('');
      }
    } finally {
      setRedeeming(false);
    }
  };

  return (
    <div>
      <div className="bg-white border border-[#e2e8f0] rounded-[22px] p-[22px] mb-[22px] shadow-[0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-6">
          <div className="lg:col-span-7">
            <span className="inline-block bg-[#f3e8ff] text-[#7e22ce] text-[11px] font-extrabold px-3 py-1 rounded-full">
              VIP SUBSCRIPTION &amp; VOUCHER
            </span>
            <h3 className="text-[22px] font-black text-[#0f172a] mt-2.5 mb-1.5">
              Redeem VIP Code or Extend Validity
            </h3>
            <p className="text-[13px] text-[#64748b] leading-[1.55] mb-4">
              Enter an Admin-issued <strong>Redeem Code</strong> below to activate or extend your 7,
              15, or 30 days VIP access.
            </p>
            <form onSubmit={handleSubmit} className="flex gap-2.5 flex-wrap">
              <input
                type="text"
                required
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="Enter Redeem Code here"
                className="flex-1 min-w-[220px] font-mono-code font-extrabold uppercase px-3.5 py-[11px] border border-[#cbd5e1] rounded-xl text-[13px] bg-[#f8fafc] text-[#0f172a] outline-none focus:border-[#7c3aed] focus:bg-white"
              />
              <button
                type="submit"
                disabled={redeeming}
                className="py-3 px-5 rounded-xl font-extrabold text-[13px] text-white bg-gradient-to-r from-[#a855f7] via-[#ec4899] to-[#f97316] shadow-[0_6px_16px_rgba(168,85,247,0.25)] hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                {redeeming ? 'Activating...' : 'Activate VIP Code'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-5 bg-gradient-to-br from-[#581c87] via-[#7e22ce] to-[#ea580c] text-white rounded-[20px] p-[22px]">
            <div className="text-[11px] font-extrabold uppercase text-[#e9d5ff] mb-1.5">
              VIP Membership Status
            </div>
            <div className="text-xl font-black mb-1">{user.planName}</div>
            <div className="text-xs text-[#f3e8ff] mb-3.5">
              Active until {fmtDate(user.planExpiresAt)} ({dLeft} Days Left)
            </div>
            <div className="bg-white/12 rounded-[14px] p-3 text-xs leading-[1.8]">
              <div className="flex justify-between">
                <span>Link Limit:</span>
                <strong>Unlimited</strong>
              </div>
              <div className="flex justify-between">
                <span>Trial Mode:</span>
                <strong>Removed</strong>
              </div>
              <div className="flex justify-between">
                <span>Link Rotation:</span>
                <strong className="text-[#6ee7b7]">Active</strong>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <div className="bg-white border border-[#e2e8f0] rounded-[22px] p-[22px] shadow-[0_4px_16px_rgba(15,23,42,0.03)]">
          <span className="inline-block bg-[#7c3aed] text-white text-[10px] font-extrabold px-2.5 py-[3px] rounded-full">
            STARTER
          </span>
          <h4 className="text-[17px] font-black text-[#0f172a] mt-2.5">7 Days VIP Pass</h4>
          <div className="text-[22px] font-black text-[#7c3aed] mt-1.5 mb-3">$4.99</div>
          <ul className="list-none text-xs text-[#475569] leading-[2]">
            <li>✓ Unlimited Links (No Trial)</li>
            <li>✓ Working Direct Redirect</li>
            <li>✓ Bulk URL Generator (1x-50x)</li>
            <li>✓ CSV &amp; TXT Export</li>
          </ul>
        </div>

        <div className="bg-white border border-[#e2e8f0] rounded-[22px] p-[22px] shadow-[0_4px_16px_rgba(15,23,42,0.03)]">
          <span className="inline-block bg-[#ea580c] text-white text-[10px] font-extrabold px-2.5 py-[3px] rounded-full">
            MOST POPULAR
          </span>
          <h4 className="text-[17px] font-black text-[#0f172a] mt-2.5">15 Days VIP Pass</h4>
          <div className="text-[22px] font-black text-[#ea580c] mt-1.5 mb-3">$8.99</div>
          <ul className="list-none text-xs text-[#475569] leading-[2]">
            <li>✓ Unlimited Links (No Trial)</li>
            <li>✓ Multi-URL Rotate Pool</li>
            <li>✓ Real-Time Click Stats</li>
            <li>✓ All Links Dropdown</li>
          </ul>
        </div>

        <div className="bg-white border border-[#e2e8f0] rounded-[22px] p-[22px] shadow-[0_4px_16px_rgba(15,23,42,0.03)]">
          <span className="inline-block bg-[#059669] text-white text-[10px] font-extrabold px-2.5 py-[3px] rounded-full">
            PRO AGENCY
          </span>
          <h4 className="text-[17px] font-black text-[#0f172a] mt-2.5">30 Days VIP Pass</h4>
          <div className="text-[22px] font-black text-[#059669] mt-1.5 mb-3">$14.99</div>
          <ul className="list-none text-xs text-[#475569] leading-[2]">
            <li>✓ Unlimited Links (No Trial)</li>
            <li>✓ Zero Limits + Batch Tools</li>
            <li>✓ Instant Voucher Activation</li>
            <li>✓ Priority Support</li>
          </ul>
        </div>
      </div>
    </div>
  );
};
