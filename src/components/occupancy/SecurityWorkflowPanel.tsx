import { useMemo, useState } from 'react';
import {
  Mail,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { BUILDING_PROFILES } from '../../context/EnergyDashboardContext';
import type {
  SecurityEventCategory,
  SecurityEventRecord,
  SecurityIncidentStatus,
} from '../../types/occupancySecurity';

interface SecurityWorkflowPanelProps {
  securityEvents: SecurityEventRecord[];
  showBuildingLabel: boolean;
  updatingEventId: number | null;
  emailingEventId: number | null;
  onUpdateEvent: (
    secId: number,
    updates: {
      status?: SecurityIncidentStatus;
      assigned_officer?: string;
      investigation_notes?: string;
    }
  ) => Promise<void>;
  onEmailSecurityEvent: (ev: SecurityEventRecord) => void;
  onAskAiSecurityEvent: (ev: SecurityEventRecord) => void;
}

const STATUS_FILTERS: ('ALL' | SecurityIncidentStatus)[] = [
  'ALL',
  'Open',
  'Investigating',
  'Escalated',
  'Resolved',
];

const CATEGORY_FILTERS: ('ALL' | SecurityEventCategory)[] = [
  'ALL',
  'Access Control',
  'CCTV Analytics',
  'Visitor Tracking',
  'Perimeter',
];

function severityTextTone(severity: SecurityEventRecord['severity']) {
  switch (severity) {
    case 'CRITICAL':
      return 'text-roseRed dark:text-rose-400';
    case 'HIGH':
      return 'text-amber-600 dark:text-amber-400';
    case 'MEDIUM':
      return 'text-royalBlue dark:text-blue-400';
    default:
      return 'text-slate-500 dark:text-slate-400';
  }
}

function statusTextTone(status: SecurityIncidentStatus) {
  switch (status) {
    case 'Open':
      return 'text-roseRed dark:text-rose-400';
    case 'Investigating':
      return 'text-amber-600 dark:text-amber-400';
    case 'Escalated':
      return 'text-purple-600 dark:text-purple-400';
    default:
      return 'text-emerald-600 dark:text-emerald-400';
  }
}

export function SecurityWorkflowPanel({
  securityEvents,
  showBuildingLabel,
  updatingEventId,
  emailingEventId,
  onUpdateEvent,
  onEmailSecurityEvent,
  onAskAiSecurityEvent,
}: SecurityWorkflowPanelProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | SecurityIncidentStatus>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | SecurityEventCategory>('ALL');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [draftNotes, setDraftNotes] = useState<Record<number, string>>({});
  const [draftOfficer, setDraftOfficer] = useState<Record<number, string>>({});

  const filteredEvents = useMemo(() => {
    return securityEvents.filter((ev) => {
      if (statusFilter !== 'ALL' && ev.status !== statusFilter) return false;
      if (categoryFilter !== 'ALL' && ev.category !== categoryFilter) return false;
      return true;
    });
  }, [categoryFilter, securityEvents, statusFilter]);

  const openCount = useMemo(
    () => securityEvents.filter((e) => e.status !== 'Resolved').length,
    [securityEvents]
  );

  const expandedIdx = useMemo(
    () =>
      expandedId === null
        ? -1
        : filteredEvents.findIndex((ev) => ev.sec_id === expandedId),
    [expandedId, filteredEvents]
  );

  return (
    <section className="bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-4 transition-colors">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-roseRed dark:text-rose-400" />
            <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
              Security Incident &amp; Investigation Workflow
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Access control violations, CCTV analytics events, triage notes &amp; team escalation
          </p>
        </div>
        <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
          {openCount} active · {securityEvents.length} total
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div
          role="group"
          aria-label="Filter incidents by status"
          className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 dark:bg-nocCardElevated p-1"
        >
          {STATUS_FILTERS.map((st) => {
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-nocCard text-royalBlue dark:text-blue-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slateDark dark:hover:text-white'
                }`}
              >
                {st === 'ALL' ? 'All Statuses' : st}
              </button>
            );
          })}
        </div>

        <select
          aria-label="Filter security events by category"
          value={categoryFilter}
          onChange={(e) =>
            setCategoryFilter(e.target.value as 'ALL' | SecurityEventCategory)
          }
          className="rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated px-2.5 py-1.5 text-xs font-medium text-slateDark dark:text-white"
        >
          {CATEGORY_FILTERS.map((cat) => (
            <option key={cat} value={cat}>
              {cat === 'ALL' ? 'All Categories' : cat}
            </option>
          ))}
        </select>
      </div>

      {filteredEvents.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 rounded-xl border border-dashed border-slate-200 dark:border-nocBorder">
          No security events match the selected filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 max-h-[460px] overflow-y-auto pr-1">
          {filteredEvents.map((ev, idx) => {
            const isExpanded = expandedId === ev.sec_id;
            const spanOddBeforeExpanded =
              expandedIdx > 0 && expandedIdx % 2 === 1 && idx === expandedIdx - 1;
            const afterCount =
              expandedIdx >= 0 ? filteredEvents.length - 1 - expandedIdx : filteredEvents.length;
            const spanOddTail =
              expandedIdx >= 0
                ? afterCount % 2 === 1 && idx === filteredEvents.length - 1
                : filteredEvents.length % 2 === 1 && idx === 0;
            const spanFullWidth = isExpanded || spanOddBeforeExpanded || spanOddTail;

            const buildingShort =
              BUILDING_PROFILES[ev.facility_id as keyof typeof BUILDING_PROFILES]
                ?.shortName || ev.facility_id;
            const isUpdating = updatingEventId === ev.sec_id;
            const isEmailing = emailingEventId === ev.sec_id;
            const notesVal =
              draftNotes[ev.sec_id] ?? ev.investigation_notes ?? '';
            const officerVal =
              draftOfficer[ev.sec_id] ?? ev.assigned_officer ?? 'Marcus Vance (Sec Lead)';

            return (
              <div
                key={ev.sec_id}
                className={`rounded-xl border border-slate-200/80 dark:border-nocBorder bg-slate-50/40 dark:bg-nocCardElevated/30 p-3.5 flex flex-col justify-between transition-colors ${
                  spanFullWidth ? 'xl:col-span-2' : ''
                } ${isExpanded ? 'bg-white dark:bg-nocCardElevated/50' : ''}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                      <span className={`font-bold ${severityTextTone(ev.severity)}`}>
                        {ev.severity}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-semibold text-slateDark dark:text-slate-200">
                        {ev.category}
                      </span>
                      {ev.rule_code && (
                        <>
                          <span className="text-slate-400">·</span>
                          <span className="font-semibold text-royalBlue dark:text-blue-400">
                            {ev.rule_code}: {ev.rule_name || 'Rule Match'}
                          </span>
                        </>
                      )}
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {ev.camera_or_badge}
                      </span>
                      {showBuildingLabel && (
                        <>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {buildingShort}
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="font-display font-bold text-sm text-slateDark dark:text-white mt-1">
                      {ev.event_type} — {ev.zone_name}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      {ev.details}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>{ev.occurred_at.slice(0, 19).replace('T', ' ')}</span>
                      <span>·</span>
                      <span>Officer: {ev.assigned_officer}</span>
                      <span>·</span>
                      <span className={`font-semibold ${statusTextTone(ev.status)}`}>
                        Status: {ev.status}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId((prev) => (prev === ev.sec_id ? null : ev.sec_id))
                      }
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold text-slateDark dark:text-white cursor-pointer"
                    >
                      {isExpanded ? 'Hide Triage' : 'Investigate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onAskAiSecurityEvent(ev)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold text-royalBlue dark:text-blue-400 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Ask AI</span>
                    </button>
                    <button
                      type="button"
                      disabled={isEmailing}
                      onClick={() => onEmailSecurityEvent(ev)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-royalBlue hover:bg-blue-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <Mail className="w-3 h-3" />
                      <span>{isEmailing ? 'Sending...' : 'Email'}</span>
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-nocBorder space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Assigned Security Officer
                        </label>
                        <input
                          type="text"
                          value={officerVal}
                          onChange={(e) =>
                            setDraftOfficer((prev) => ({
                              ...prev,
                              [ev.sec_id]: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-1.5 text-xs text-slateDark dark:text-white"
                        />
                      </div>
                      <div className="flex items-end gap-1.5 flex-wrap">
                        {(['Investigating', 'Escalated', 'Resolved'] as SecurityIncidentStatus[]).map(
                          (nextStatus) => (
                            <button
                              key={nextStatus}
                              type="button"
                              disabled={isUpdating}
                              onClick={() =>
                                void onUpdateEvent(ev.sec_id, {
                                  status: nextStatus,
                                  assigned_officer: officerVal,
                                  investigation_notes: notesVal,
                                })
                              }
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50 ${
                                nextStatus === 'Resolved'
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                  : nextStatus === 'Escalated'
                                  ? 'bg-roseRed hover:bg-rose-700 text-white'
                                  : 'bg-amber-500 hover:bg-amber-600 text-white'
                              }`}
                            >
                              {isUpdating ? 'Saving...' : `Mark ${nextStatus}`}
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Investigation Findings &amp; CCTV/Badge Notes
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={notesVal}
                          onChange={(e) =>
                            setDraftNotes((prev) => ({
                              ...prev,
                              [ev.sec_id]: e.target.value,
                            }))
                          }
                          placeholder="Record badge verification, CCTV clip review, or guard dispatch..."
                          className="flex-1 rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-1.5 text-xs text-slateDark dark:text-white"
                        />
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() =>
                            void onUpdateEvent(ev.sec_id, {
                              assigned_officer: officerVal,
                              investigation_notes: notesVal,
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-slateDark dark:bg-slate-700 hover:bg-slate-800 text-white text-[11px] font-semibold cursor-pointer shrink-0 disabled:opacity-50"
                        >
                          Save Notes
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
