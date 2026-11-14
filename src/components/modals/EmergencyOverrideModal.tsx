import { ShieldAlert, X } from 'lucide-react';
import { useState } from 'react';
import { ChillerUnit, SiteId } from '../../types/facility';

interface EmergencyOverrideModalProps {
  target: {
    siteId: Exclude<SiteId, 'all'>;
    siteName: string;
    chiller: ChillerUnit;
  } | null;
  onClose: () => void;
  onConfirm: (siteId: Exclude<SiteId, 'all'>, chillerId: string, reason: string) => void;
}

export function EmergencyOverrideModal({
  target,
  onClose,
  onConfirm,
}: EmergencyOverrideModalProps) {
  const [reason, setReason] = useState('Scheduled condenser inspection & valve isolation');

  if (!target) return null;
  const isLockedOut = target.chiller.status === 'Locked Out';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/25 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chiller-override-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#CBD5E1] bg-white shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div
              className={`mt-0.5 p-2 rounded-lg ${
                isLockedOut ? 'bg-[#ECFDF5] text-[#065F46]' : 'bg-[#FFF1F2] text-[#E11D48]'
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div>
              <div className="font-mono text-[11px] font-medium text-[#64748B]">
                {target.chiller.tag} · {target.siteName}
              </div>
              <h2
                id="chiller-override-title"
                className="font-display text-[16px] font-semibold text-[#0F172A]"
              >
                {isLockedOut ? 'Restore Chiller to Autonomous Staging' : 'Confirm Safety Lockout'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close confirmation modal"
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-[13px] text-[#434655] leading-relaxed">
            {isLockedOut
              ? `Restoring ${target.chiller.name} (${target.chiller.capacityTons} Tons) re-enables autonomous variable primary flow balancing across the campus header.`
              : `Engaging a manual safety lockout on ${target.chiller.name} immediately isolates its compressor and redistributes cooling tonnage to standby plant units.`}
          </p>

          {!isLockedOut && (
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-[#0F172A]">
                Lockout Log Reason
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white text-[13px] text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-[3px] focus:ring-[#2563EB]/15"
              />
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg border border-[#E2E8F0] bg-white text-[13px] font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm(target.siteId, target.chiller.id, reason);
              onClose();
            }}
            className={`h-9 px-4 rounded-lg text-white text-[13px] font-medium transition-colors ${
              isLockedOut
                ? 'bg-[#2563EB] hover:bg-[#1D4ED8]'
                : 'bg-[#E11D48] hover:bg-[#BE123C]'
            }`}
          >
            {isLockedOut ? 'Restore Chiller Online' : 'Engage Safety Lockout'}
          </button>
        </div>
      </div>
    </div>
  );
}
