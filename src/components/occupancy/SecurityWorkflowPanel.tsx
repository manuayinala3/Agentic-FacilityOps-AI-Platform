import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Mail,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { BUILDING_PROFILES } from '../../context/EnergyDashboardContext';
import type {
  SecurityEventCategory,
  SecurityEventRecord,
  SecurityIncidentStatus,
  SecurityRuleEvaluation,
} from '../../types/occupancySecurity';

export interface SecurityWorkflowExternalFilter {
  status?: 'ALL' | SecurityIncidentStatus;
  category?: 'ALL' | SecurityEventCategory;
  ruleCode?: string | null;
  nonce: number;
}

interface SecurityWorkflowPanelProps {
  securityEvents: SecurityEventRecord[];
  securityRules?: SecurityRuleEvaluation[];
  showBuildingLabel: boolean;
  updatingEventId: number | null;
  emailingEventId: number | null;
  externalFilter?: SecurityWorkflowExternalFilter | null;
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

const SEVERITY_FILTERS: ('ALL' | SecurityEventRecord['severity'])[] = [
  'ALL',
  'CRITICAL',
  'HIGH',
  'MEDIUM',
  'LOW',
];

const OFFICER_PRESETS = [
  'Nadia Kouri',
  'Marcus Vance (Sec Lead)',
  'Security Desk A',
  'Perimeter Response Team',
];

function severityTextTone(severity: SecurityEventRecord['severity']) {
  switch (severity) {
    case 'CRITICAL':
      return 'text-rose-600 dark:text-rose-400';
    case 'HIGH':
      return 'text-amber-700 dark:text-amber-400';
    case 'MEDIUM':
      return 'text-[#2B4C7E] dark:text-[#7BA6E0]';
    default:
      return 'text-neutral-500 dark:text-neutral-400';
  }
}

function statusTextTone(status: SecurityIncidentStatus) {
  switch (status) {
    case 'Open':
      return 'text-rose-600 dark:text-rose-400';
    case 'Investigating':
      return 'text-amber-700 dark:text-amber-400';
    case 'Escalated':
      return 'text-[#2B4C7E] dark:text-[#7BA6E0]';
    default:
      return 'text-emerald-700 dark:text-emerald-400';
  }
}

export function SecurityWorkflowPanel({
  securityEvents,
  securityRules = [],
  showBuildingLabel,
  updatingEventId,
  emailingEventId,
  externalFilter,
  onUpdateEvent,
  onEmailSecurityEvent,
  onAskAiSecurityEvent,
}: SecurityWorkflowPanelProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | SecurityIncidentStatus>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | SecurityEventCategory>('ALL');
  const [severityFilter, setSeverityFilter] = useState<'ALL' | SecurityEventRecord['severity']>('ALL');
  const [ruleFilter, setRuleFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [draftNotes, setDraftNotes] = useState<Record<number, string>>({});
  const [draftOfficer, setDraftOfficer] = useState<Record<number, string>>({});

  useEffect(() => {
    if (!externalFilter) return;
    if (externalFilter.status !== undefined) setStatusFilter(externalFilter.status);
    if (externalFilter.category !== undefined) setCategoryFilter(externalFilter.category);
    if (externalFilter.ruleCode !== undefined) setRuleFilter(externalFilter.ruleCode);
  }, [externalFilter]);

  const triggeredRules = useMemo(
    () => securityRules.filter((r) => r.status === 'Triggered'),
    [securityRules]
  );

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return securityEvents.filter((ev) => {
      if (statusFilter !== 'ALL' && ev.status !== statusFilter) return false;
      if (categoryFilter !== 'ALL' && ev.category !== categoryFilter) return false;
      if (severityFilter !== 'ALL' && ev.severity !== severityFilter) return false;
      if (ruleFilter && ev.rule_code !== ruleFilter) return false;
      if (q) {
        const hay = `${ev.event_type} ${ev.zone_name} ${ev.camera_or_badge} ${ev.assigned_officer} ${ev.rule_code || ''} ${ev.rule_name || ''} ${ev.details}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [categoryFilter, ruleFilter, searchQuery, securityEvents, severityFilter, statusFilter]);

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

  const hasActiveFilters =
    statusFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    severityFilter !== 'ALL' ||
    ruleFilter !== null ||
    searchQuery.trim().length > 0;

  return (
    <section className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 transition-colors">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
              Security Incident &amp; Investigation Workflow
            </h2>
          </div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Access control violations, CCTV analytics events, triage notes &amp; team escalation
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {triggeredRules.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
              <span>Rule triggers:</span>
              {triggeredRules.map((rule, i) => {
                const isRuleActive = ruleFilter === rule.rule_code;
                return (
                  <span key={rule.rule_code} className="inline-flex items-center gap-1.5">
                    {i > 0 && <span aria-hidden="true">·</span>}
                    <button
                      type="button"
                      onClick={() =>
                        setRuleFilter((prev) =>
                          prev === rule.rule_code ? null : rule.rule_code
                        )
                      }
                      title={`${rule.rule_name}: ${rule.trigger_condition}`}
                      className={`font-semibold cursor-pointer hover:underline ${
                        isRuleActive
                          ? 'text-[#2B4C7E] dark:text-[#7BA6E0] underline'
                          : rule.severity === 'CRITICAL'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {rule.rule_code} ({rule.matches_count})
                    </button>
                  </span>
                );
              })}
            </div>
          )}
          <span className="font-mono text-xs font-semibold text-neutral-700 dark:text-neutral-300 tabular-nums">
            {openCount} active · {securityEvents.length} total
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
        <div
          role="group"
          aria-label="Filter incidents by status"
          className="inline-flex flex-wrap items-center gap-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-0.5"
        >
          {STATUS_FILTERS.map((st) => {
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-[#1C2331] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                }`}
              >
                {st === 'ALL' ? 'All Statuses' : st}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search zone, badge, rule..."
              aria-label="Search security incidents"
              className="w-44 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] pl-7 pr-7 py-1.5 text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-[#2B4C7E]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear security search"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter security events by severity"
            value={severityFilter}
            onChange={(e) =>
              setSeverityFilter(e.target.value as 'ALL' | SecurityEventRecord['severity'])
            }
            className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs font-medium text-neutral-800 dark:text-neutral-200"
          >
            {SEVERITY_FILTERS.map((sev) => (
              <option key={sev} value={sev}>
                {sev === 'ALL' ? 'All Severities' : sev}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter security events by category"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as 'ALL' | SecurityEventCategory)
            }
            className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs font-medium text-neutral-800 dark:text-neutral-200"
          >
            {CATEGORY_FILTERS.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'ALL' ? 'All Categories' : cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filteredEvents.length === 0 ? (
        <div className="py-8 text-center text-xs text-neutral-500 dark:text-neutral-400 rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 space-y-2">
          <p>No security events match the selected filters.</p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('ALL');
                setCategoryFilter('ALL');
                setSeverityFilter('ALL');
                setRuleFilter(null);
                setSearchQuery('');
              }}
              className="text-[11px] font-medium text-[#2B4C7E] dark:text-[#7BA6E0] hover:underline cursor-pointer"
            >
              Reset All Security Filters
            </button>
          )}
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
                className={`rounded-lg border p-3.5 flex flex-col justify-between transition-colors ${
                  spanFullWidth ? 'xl:col-span-2' : ''
                } ${
                  isExpanded
                    ? 'border-[#2B4C7E]/45 dark:border-[#7BA6E0]/45 bg-white dark:bg-neutral-900/60'
                    : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                      <span className={`font-semibold ${severityTextTone(ev.severity)}`}>
                        {ev.severity}
                      </span>
                      <span className="text-neutral-400">·</span>
                      <span className="font-medium text-neutral-800 dark:text-neutral-200">
                        {ev.category}
                      </span>
                      {ev.rule_code && (
                        <>
                          <span className="text-neutral-400">·</span>
                          <span className="font-semibold text-[#2B4C7E] dark:text-[#7BA6E0]">
                            {ev.rule_code}: {ev.rule_name || 'Rule Match'}
                          </span>
                        </>
                      )}
                      <span className="text-neutral-400">·</span>
                      <span className="text-neutral-500 dark:text-neutral-400">
                        {ev.camera_or_badge}
                      </span>
                      {showBuildingLabel && (
                        <>
                          <span className="text-neutral-400">·</span>
                          <span className="text-neutral-500 dark:text-neutral-400">
                            {buildingShort}
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100 mt-1">
                      {ev.event_type} — {ev.zone_name}
                    </h3>
                    <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-1 leading-relaxed">
                      {ev.details}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-neutral-500 dark:text-neutral-400 tabular-nums">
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
                    {ev.status !== 'Resolved' && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() =>
                          void onUpdateEvent(ev.sec_id, {
                            status: 'Resolved',
                            assigned_officer: officerVal,
                            investigation_notes:
                              notesVal || 'Verified and cleared via Security Operations.',
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-200 dark:border-emerald-800/60 bg-white dark:bg-[#141923] hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{isUpdating ? 'Saving...' : 'Resolve'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId((prev) => (prev === ev.sec_id ? null : ev.sec_id))
                      }
                      className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-[11px] font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                    >
                      {isExpanded ? 'Hide Triage' : 'Investigate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onAskAiSecurityEvent(ev)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-[11px] font-medium text-[#2B4C7E] dark:text-[#7BA6E0] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Ask AI</span>
                    </button>
                    <button
                      type="button"
                      disabled={isEmailing}
                      onClick={() => onEmailSecurityEvent(ev)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#2B4C7E] hover:bg-[#223D66] text-white text-[11px] font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <Mail className="w-3 h-3" />
                      <span>{isEmailing ? 'Sending...' : 'Email'}</span>
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-3 pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                          Assigned Security Officer
                        </label>
                        <input
                          type="text"
                          list={`officers-${ev.sec_id}`}
                          value={officerVal}
                          onChange={(e) =>
                            setDraftOfficer((prev) => ({
                              ...prev,
                              [ev.sec_id]: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-1 focus:ring-[#2B4C7E]"
                        />
                        <datalist id={`officers-${ev.sec_id}`}>
                          {OFFICER_PRESETS.map((name) => (
                            <option key={name} value={name} />
                          ))}
                        </datalist>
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
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors ${
                                nextStatus === 'Resolved'
                                  ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                                  : nextStatus === 'Escalated'
                                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                                  : 'bg-amber-600 hover:bg-amber-700 text-white'
                              }`}
                            >
                              {isUpdating ? 'Saving...' : `Mark ${nextStatus}`}
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-neutral-700 dark:text-neutral-300 mb-1">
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
                          className="flex-1 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-[#2B4C7E]"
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
                          className="px-3 py-1.5 rounded-lg bg-neutral-900 dark:bg-neutral-200 hover:bg-neutral-800 dark:hover:bg-white text-white dark:text-neutral-900 text-[11px] font-medium cursor-pointer shrink-0 disabled:opacity-50 whitespace-nowrap transition-colors"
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
