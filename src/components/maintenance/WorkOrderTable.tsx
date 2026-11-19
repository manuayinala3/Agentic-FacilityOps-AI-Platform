import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Mail,
  Send,
  Wrench,
} from 'lucide-react';
import type { WorkOrderRecord, WorkOrderStatus } from '../../types/maintenance';

interface WorkOrderTableProps {
  workOrders: WorkOrderRecord[];
  dispatchingNo: string | null;
  emailingNo: string | null;
  onDispatch: (
    workOrderNo: string,
    newStatus: WorkOrderStatus,
    assignedTechnician?: string
  ) => void;
  onEmailManager: (workOrder: WorkOrderRecord) => void;
  onInspectAsset: (assetId: string) => void;
  showBuildingLabel?: boolean;
}

const BUILDING_SHORT_MAP: Record<string, string> = {
  'FAC-001': 'Building A',
  'FAC-002': 'Building B',
  'FAC-003': 'Building C',
};

const STATUS_FILTERS: ('ALL' | WorkOrderStatus)[] = [
  'ALL',
  'Open — Escalation Ready',
  'Scheduled Check',
  'In Progress',
  'Resolved',
];

const TECHNICIANS = [
  'Marcus Vance (Lead Tech)',
  'Priya Nair (HVAC Specialist)',
  'Arjun Mehta (Electrical Tech)',
  'Rohan Verma (Field Engineer)',
];

export function WorkOrderTable({
  workOrders,
  dispatchingNo,
  emailingNo,
  onDispatch,
  onEmailManager,
  onInspectAsset,
  showBuildingLabel = false,
}: WorkOrderTableProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | WorkOrderStatus>('ALL');
  const [techOverrides, setTechOverrides] = useState<Record<string, string>>({});

  const filtered =
    statusFilter === 'ALL'
      ? workOrders
      : workOrders.filter((w) => w.status === statusFilter);

  return (
    <section className="bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-5 transition-colors">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-4">
        <div>
          <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
            Predictive Work Orders &amp; Autonomous Dispatch
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Track scheduled preventive interventions, assign field engineers, and escalate alerts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_FILTERS.map((st) => {
            const count =
              st === 'ALL'
                ? workOrders.length
                : workOrders.filter((w) => w.status === st).length;
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-royalBlue text-white'
                    : 'bg-slate-100 dark:bg-nocCardElevated text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                {st === 'ALL' ? 'All' : st} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-nocBorder p-6 text-center space-y-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No work orders match the selected filter.
          </p>
          {statusFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className="text-xs font-semibold text-royalBlue dark:text-blue-400 hover:underline cursor-pointer"
            >
              Reset status filter
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-nocBorder text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-4 font-semibold">Ticket &amp; Equipment</th>
                <th className="py-2.5 pr-4 font-semibold">Predicted Issue</th>
                <th className="py-2.5 pr-4 font-semibold">Target Date</th>
                <th className="py-2.5 pr-4 font-semibold">Est. Cost</th>
                <th className="py-2.5 pr-4 font-semibold">Assigned Engineer</th>
                <th className="py-2.5 pr-4 font-semibold">Status</th>
                <th className="py-2.5 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((wo) => {
                const isCritical = wo.severity === 'CRITICAL' || wo.severity === 'HIGH';
                const isResolved = wo.status === 'Resolved';
                const isInProgress = wo.status === 'In Progress';
                const selectedTech =
                  techOverrides[wo.work_order_no] ??
                  wo.assigned_technician ??
                  TECHNICIANS[0];
                const isBusy = dispatchingNo === wo.work_order_no;
                const isEmailing = emailingNo === wo.work_order_no;

                return (
                  <tr
                    key={wo.work_order_no}
                    className="hover:bg-slate-50/80 dark:hover:bg-nocCardElevated/40 transition-colors"
                  >
                    <td className="py-3 pr-4 align-top whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onInspectAsset(wo.asset_id)}
                        className="text-left group cursor-pointer"
                      >
                        <div className="font-mono text-[11px] font-bold text-royalBlue dark:text-blue-400 group-hover:underline tabular-nums">
                          {wo.work_order_no}
                        </div>
                        <div className="font-semibold text-slateDark dark:text-white mt-0.5">
                          {wo.asset_name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {showBuildingLabel
                            ? `${BUILDING_SHORT_MAP[wo.facility_id] || wo.facility_id} · `
                            : ''}
                          {wo.asset_id} · {wo.severity}
                        </div>
                      </button>
                    </td>

                    <td className="py-3 pr-4 align-top max-w-xs">
                      <div className="flex items-start gap-1.5">
                        {isCritical && !isResolved ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-roseRed shrink-0 mt-0.5" />
                        ) : isResolved ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <p className="font-medium text-slateDark dark:text-slate-100">
                            {wo.issue_type}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Window: {wo.predicted_failure_window} · {wo.downtime_avoided_hours}h downtime avoided
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 pr-4 align-top font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                      {wo.maintenance_date}
                    </td>

                    <td className="py-3 pr-4 align-top font-mono font-bold text-slateDark dark:text-white whitespace-nowrap tabular-nums">
                      ₹{(wo.estimated_cost_inr || 0).toLocaleString('en-IN')}
                    </td>

                    <td className="py-3 pr-4 align-top whitespace-nowrap">
                      {isResolved ? (
                        <span className="text-slate-600 dark:text-slate-300">
                          {wo.assigned_technician || 'Unassigned'}
                        </span>
                      ) : (
                        <select
                          aria-label={`Assign technician for ${wo.work_order_no}`}
                          value={selectedTech}
                          onChange={(e) =>
                            setTechOverrides((prev) => ({
                              ...prev,
                              [wo.work_order_no]: e.target.value,
                            }))
                          }
                          className="rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated px-2 py-1 text-[11px] font-medium text-slateDark dark:text-white"
                        >
                          {!TECHNICIANS.includes(selectedTech) && (
                            <option value={selectedTech}>{selectedTech}</option>
                          )}
                          {TECHNICIANS.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>

                    <td className="py-3 pr-4 align-top whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          isResolved
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : isInProgress
                            ? 'text-royalBlue dark:text-blue-400'
                            : wo.status === 'Open — Escalation Ready'
                            ? 'text-roseRed dark:text-rose-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        <Wrench className="w-3 h-3 shrink-0" />
                        <span>{wo.status}</span>
                      </span>
                    </td>

                    <td className="py-3 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {!isResolved && !isInProgress && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              onDispatch(wo.work_order_no, 'In Progress', selectedTech)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-royalBlue hover:bg-blue-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <Send className="w-3 h-3" />
                            <span>{isBusy ? 'Updating...' : 'Dispatch'}</span>
                          </button>
                        )}

                        {!isResolved && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              onDispatch(wo.work_order_no, 'Resolved', selectedTech)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Resolve</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isEmailing}
                          onClick={() => onEmailManager(wo)}
                          title="Email Maintenance Manager"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated hover:bg-slate-50 dark:hover:bg-slate-800 text-slateDark dark:text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          <Mail className="w-3 h-3 text-royalBlue dark:text-blue-400" />
                          <span>{isEmailing ? 'Sending...' : 'Email'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
