import { useState } from 'react';
import { Briefcase, CheckCircle2, Loader2, SlidersHorizontal } from 'lucide-react';
import { formatBuildingName } from '../navigation/milestoneViews';
import type {
  M4VendorContract,
  VendorActionTag,
} from '../../types/costExecutive';

interface VendorOptimizationCardProps {
  vendors: M4VendorContract[];
  optimizingVendorId: string | null;
  onOptimizeVendor: (vendorId: string, action: VendorActionTag) => Promise<void>;
}

const ACTION_OPTIONS: VendorActionTag[] = [
  'Consolidate',
  'Renegotiate',
  'Monitor',
  'Optimal',
];

function formatUsd(n: number): string {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

export function VendorOptimizationCard({
  vendors,
  optimizingVendorId,
  onOptimizeVendor,
}: VendorOptimizationCardProps) {
  const [selectedActions, setSelectedActions] = useState<
    Record<string, VendorActionTag>
  >({});

  const totalRetainer = vendors.reduce((s, v) => s + v.monthly_retainer_usd, 0);
  const totalReclaimable = vendors.reduce((s, v) => s + v.reclaimable_usd, 0);

  return (
    <section className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Briefcase className="w-4 h-4" />
          </span>
          <div>
            <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
              Vendor Contract Governance &amp; Spend Reclamation
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Monitor vendor utilization vs. SLA scores and apply consolidation or renegotiation strategies
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 font-mono text-xs tabular-nums">
          <span className="text-neutral-500 dark:text-neutral-400">
            Retainers:{' '}
            <strong className="text-neutral-900 dark:text-neutral-100">
              {formatUsd(totalRetainer)}/mo
            </strong>
          </span>
          <span className="text-amber-700 dark:text-amber-400 font-semibold">
            Reclaimable: {formatUsd(totalReclaimable)}/mo
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[11px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              <th className="py-2 pr-4 font-medium">Vendor &amp; Service</th>
              <th className="py-2 pr-4 font-medium">Building</th>
              <th className="py-2 pr-4 font-medium text-right">Monthly Retainer</th>
              <th className="py-2 pr-4 font-medium text-right">Utilization</th>
              <th className="py-2 pr-4 font-medium text-right">SLA Score</th>
              <th className="py-2 pr-4 font-medium text-right">Reclaimable</th>
              <th className="py-2 pr-4 font-medium">Strategy</th>
              <th className="py-2 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
            {vendors.map((v) => {
              const isBusy = optimizingVendorId === v.vendor_id;
              const chosenAction = selectedActions[v.vendor_id] ?? v.action_tag;
              const isOptimal = v.action_tag === 'Optimal' && v.reclaimable_usd === 0;

              return (
                <tr
                  key={v.vendor_id}
                  className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50 transition-colors"
                >
                  <td className="py-2.5 pr-4">
                    <div className="font-medium text-neutral-900 dark:text-neutral-100">
                      {v.vendor_name}
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {v.vendor_id} · {v.service_domain}
                    </div>
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-[11px] text-neutral-600 dark:text-neutral-300 whitespace-nowrap">
                    {formatBuildingName(v.facility_id)}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono font-medium text-neutral-900 dark:text-neutral-100 tabular-nums">
                    {formatUsd(v.monthly_retainer_usd)}
                  </td>
                  <td
                    className={`py-2.5 pr-4 text-right font-mono font-semibold tabular-nums ${
                      v.utilization_pct < 65
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-neutral-700 dark:text-neutral-200'
                    }`}
                  >
                    {v.utilization_pct}%
                  </td>
                  <td
                    className={`py-2.5 pr-4 text-right font-mono font-semibold tabular-nums ${
                      v.sla_score_pct >= 92
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {v.sla_score_pct}%
                  </td>
                  <td
                    className={`py-2.5 pr-4 text-right font-mono font-semibold tabular-nums ${
                      v.reclaimable_usd > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-neutral-400 dark:text-neutral-500'
                    }`}
                  >
                    {v.reclaimable_usd > 0 ? `${formatUsd(v.reclaimable_usd)}/mo` : '—'}
                  </td>
                  <td className="py-2.5 pr-4">
                    <select
                      aria-label={`Strategy for ${v.vendor_name}`}
                      value={chosenAction}
                      onChange={(e) =>
                        setSelectedActions((prev) => ({
                          ...prev,
                          [v.vendor_id]: e.target.value as VendorActionTag,
                        }))
                      }
                      className="h-8 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2 text-xs text-neutral-800 dark:text-neutral-200"
                    >
                      {ACTION_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 text-right whitespace-nowrap">
                    {isOptimal && chosenAction === 'Optimal' ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Optimized</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void onOptimizeVendor(v.vendor_id, chosenAction)}
                        className="h-8 inline-flex items-center gap-1 px-3 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium text-[#2B4C7E] dark:text-[#7BA6E0] cursor-pointer disabled:opacity-50 whitespace-nowrap transition-colors"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                        )}
                        <span>{isBusy ? 'Applying...' : 'Optimize'}</span>
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
