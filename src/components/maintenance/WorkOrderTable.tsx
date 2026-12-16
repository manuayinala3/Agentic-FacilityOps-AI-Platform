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

const STATUS_DISPLAY_LABELS: Record<'ALL' | WorkOrderStatus, string> = {
  ALL: 'All',
  'Open — Escalation Ready': 'Needs Action',
  'Scheduled Check': 'Planned',
  'In Progress': 'In Progress',
  Resolved: 'Done',
};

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
    <section className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-4">
        <div>
          <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
            Repair Tasks &amp; Team Assignments
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Track planned fixes, assign a technician, or send a task by email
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
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                  active
                    ? 'bg-[#2B4C7E] text-white border-[#2B4C7E]'
                    : 'bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800'
                }`}
              >
                {STATUS_DISPLAY_LABELS[st]} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-6 text-center space-y-2">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            No repair tasks match this filter.
          </p>
          {statusFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className="text-xs font-medium text-[#2B4C7E] dark:text-[#7BA6E0] hover:underline cursor-pointer"
            >
              Show all tasks
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400">
                <th className="py-2.5 pr-4 font-medium">Task &amp; Machine</th>
                <th className="py-2.5 pr-4 font-medium">Problem Found</th>
                <th className="py-2.5 pr-4 font-medium">Due Date</th>
                <th className="py-2.5 pr-4 font-medium">Est. Cost</th>
                <th className="py-2.5 pr-4 font-medium">Technician</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                <th className="py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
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
                    className="hover:bg-neutral-50/80 dark:hover:bg-neutral-800/40 transition-colors"
                  >
                    <td className="py-3 pr-4 align-top whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onInspectAsset(wo.asset_id)}
                        className="text-left group cursor-pointer"
                      >
                        <div className="font-mono text-[11px] font-semibold text-[#2B4C7E] dark:text-[#7BA6E0] group-hover:underline tabular-nums">
                          {wo.work_order_no}
                        </div>
                        <div className="font-medium text-neutral-900 dark:text-neutral-100 mt-0.5">
                          {wo.asset_name}
                        </div>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                          {showBuildingLabel
                            ? `${BUILDING_SHORT_MAP[wo.facility_id] || wo.facility_id} · `
                            : ''}
                          {wo.severity} priority
                        </div>
                      </button>
                    </td>

                    <td className="py-3 pr-4 align-top max-w-xs">
                      <div className="flex items-start gap-1.5">
                        {isCritical && !isResolved ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                        ) : isResolved ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <p className="font-medium text-neutral-900 dark:text-neutral-100">
                            {wo.issue_type}
                          </p>
                          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                            Check within: {wo.predicted_failure_window} · saves {wo.downtime_avoided_hours}h downtime
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 pr-4 align-top font-mono text-[11px] text-neutral-600 dark:text-neutral-300 whitespace-nowrap tabular-nums">
                      {wo.maintenance_date}
                    </td>

                    <td className="py-3 pr-4 align-top font-mono font-semibold text-neutral-900 dark:text-neutral-100 whitespace-nowrap tabular-nums">
                      ₹{(wo.estimated_cost_inr || 0).toLocaleString('en-IN')}
                    </td>

                    <td className="py-3 pr-4 align-top whitespace-nowrap">
                      {isResolved ? (
                        <span className="text-neutral-600 dark:text-neutral-300">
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
                          className="rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-2 py-1 text-[11px] font-medium text-neutral-900 dark:text-neutral-100"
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
                        className={`inline-flex items-center gap-1 font-medium ${
                          isResolved
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : isInProgress
                            ? 'text-[#2B4C7E] dark:text-[#7BA6E0]'
                            : wo.status === 'Open — Escalation Ready'
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        <Wrench className="w-3 h-3 shrink-0" />
                        <span>{STATUS_DISPLAY_LABELS[wo.status] || wo.status}</span>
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
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#2B4C7E] hover:bg-[#223D66] text-white text-[11px] font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <Send className="w-3 h-3" />
                            <span>{isBusy ? 'Saving...' : 'Start Work'}</span>
                          </button>
                        )}

                        {!isResolved && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              onDispatch(wo.work_order_no, 'Resolved', selectedTech)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-emerald-700 dark:text-emerald-400 text-[11px] font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Mark Done</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={isEmailing}
                          onClick={() => onEmailManager(wo)}
                          title="Email Maintenance Manager"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200 text-[11px] font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          <Mail className="w-3 h-3 text-neutral-500" />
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
