import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  FileText,
  Search,
  ShieldCheck,
  Workflow,
  X,
} from 'lucide-react';
import { formatBuildingName } from '../navigation/milestoneViews';
import type {
  EnterpriseAuditLogRecord,
  M4BudgetAlert,
  M4OrchestrationEvent,
} from '../../types/costExecutive';

interface ExecutiveLogsPanelProps {
  orchestrationLogs: M4OrchestrationEvent[];
  budgetAlerts: M4BudgetAlert[];
}

const AGENT_NAME_LABELS: Record<string, string> = {
  M1: 'Energy Intelligence & Monitoring',
  M2: 'Predictive Maintenance System',
  M3: 'Occupancy & Security Intelligence',
  M4: 'Cost Optimization & Enterprise Deployment',
};

export function ExecutiveLogsPanel({
  orchestrationLogs,
  budgetAlerts,
}: ExecutiveLogsPanelProps) {
  const [auditLogs, setAuditLogs] = useState<EnterpriseAuditLogRecord[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(true);
  const [activeTab, setActiveTab] = useState<
    'all' | 'orchestration' | 'alerts' | 'audit'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoadingAudit(true);
    fetch('/api/enterprise/audit-logs?limit=25')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { logs?: EnterpriseAuditLogRecord[] } | null) => {
        if (!cancelled && data && Array.isArray(data.logs)) {
          setAuditLogs(data.logs);
        }
      })
      .catch(() => {
        // leave empty if unavailable
      })
      .finally(() => {
        if (!cancelled) setLoadingAudit(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const q = searchQuery.trim().toLowerCase();

  const filteredOrch = useMemo(() => {
    if (!q) return orchestrationLogs;
    return orchestrationLogs.filter((ev) =>
      `${ev.playbook_name} ${ev.trigger_agent} ${ev.collaborating_agents} ${ev.facility_id} ${formatBuildingName(ev.facility_id)} ${ev.action_summary}`
        .toLowerCase()
        .includes(q)
    );
  }, [orchestrationLogs, q]);

  const filteredAlerts = useMemo(() => {
    if (!q) return budgetAlerts;
    return budgetAlerts.filter((a) =>
      `${a.facility_id} ${formatBuildingName(a.facility_id)} ${a.category} ${a.severity} ${a.message}`
        .toLowerCase()
        .includes(q)
    );
  }, [budgetAlerts, q]);

  const filteredAudit = useMemo(() => {
    if (!q) return auditLogs;
    return auditLogs.filter((log) =>
      `${log.actor_role} ${log.action} ${log.path} ${log.facility_id || ''} ${log.facility_id ? formatBuildingName(log.facility_id) : ''} ${log.details || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [auditLogs, q]);

  const showOrch = activeTab === 'all' || activeTab === 'orchestration';
  const showAlerts = activeTab === 'all' || activeTab === 'alerts';
  const showAudit = activeTab === 'all' || activeTab === 'audit';

  return (
    <section className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#2B4C7E] dark:text-[#7BA6E0]" />
            <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
              Cost Activity, Smart Coordination &amp; History
            </h2>
          </div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Search smart fix runs, budget warning alerts, and past activity records
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Filter cost activity type"
            className="inline-flex items-center gap-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 p-0.5 border border-neutral-200 dark:border-neutral-800"
          >
            {(
              [
                { key: 'all', label: 'All' },
                {
                  key: 'orchestration',
                  label: `Smart Fixes (${orchestrationLogs.length})`,
                },
                { key: 'alerts', label: `Budget Warnings (${budgetAlerts.length})` },
                { key: 'audit', label: `Activity (${auditLogs.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === tab.key
                    ? 'bg-white dark:bg-[#1C2331] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search logs..."
              aria-label="Search executive logs"
              className="h-8 pl-8 pr-7 w-44 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-[#2B4C7E]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Orchestration Log Feed */}
      {showOrch && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
            <Workflow className="w-3.5 h-3.5 text-[#2B4C7E] dark:text-[#7BA6E0]" />
            <span>Smart Coordination Runs ({filteredOrch.length})</span>
          </div>
          {filteredOrch.length === 0 ? (
            <div className="rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-4 text-center text-xs text-neutral-500 dark:text-neutral-400">
              No smart coordination runs match your search.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-neutral-50 dark:bg-neutral-900/70 border-b border-neutral-200 dark:border-neutral-800 text-[11px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    <th className="py-2.5 px-3 font-medium">Time</th>
                    <th className="py-2.5 px-3 font-medium">Started By · Building</th>
                    <th className="py-2.5 px-3 font-medium">Fix Plan</th>
                    <th className="py-2.5 px-3 font-medium">What Changed</th>
                    <th className="py-2.5 px-3 font-medium text-right">Monthly Savings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {filteredOrch.map((ev) => (
                    <tr
                      key={ev.event_id}
                      className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40"
                    >
                      <td className="py-2.5 px-3 font-mono text-[11px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap tabular-nums">
                        {ev.created_at.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] font-semibold text-[#2B4C7E] dark:text-[#7BA6E0] whitespace-nowrap">
                        {AGENT_NAME_LABELS[ev.trigger_agent] || ev.trigger_agent} · {formatBuildingName(ev.facility_id)}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                        {ev.playbook_name}
                      </td>
                      <td className="py-2.5 px-3 text-neutral-600 dark:text-neutral-300 max-w-md truncate">
                        {ev.action_summary}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                        ₹{Math.round(ev.savings_realized_usd).toLocaleString('en-IN')}/mo
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Budget Variance Alerts */}
      {showAlerts && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            <span>Budget Warning Alerts ({filteredAlerts.length})</span>
          </div>
          {filteredAlerts.length === 0 ? (
            <div className="rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-4 text-center text-xs text-neutral-500 dark:text-neutral-400">
              No budget warnings for this building.
            </div>
          ) : (
            <div className="divide-y divide-neutral-100 dark:divide-neutral-800 rounded-lg border border-neutral-200 dark:border-neutral-800">
              {filteredAlerts.map((alert) => (
                <div
                  key={alert.alert_id}
                  className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] font-semibold text-neutral-900 dark:text-neutral-100">
                      {formatBuildingName(alert.facility_id)} · {alert.category} · {alert.severity}
                    </div>
                    <p className="text-neutral-600 dark:text-neutral-300 mt-0.5">
                      {alert.message}
                    </p>
                  </div>
                  <span
                    className={`font-mono font-semibold tabular-nums shrink-0 ${
                      alert.variance_pct > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {alert.variance_pct > 0
                      ? `+${alert.variance_pct}%`
                      : `${alert.variance_pct}%`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Governance Audit Log */}
      {showAudit && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
            <ShieldCheck className="w-3.5 h-3.5 text-[#2B4C7E] dark:text-[#7BA6E0]" />
            <span>System Activity History ({filteredAudit.length})</span>
          </div>
          {loadingAudit && auditLogs.length === 0 ? (
            <div className="h-20 rounded-lg bg-neutral-100 dark:bg-neutral-800/60 animate-pulse" />
          ) : filteredAudit.length === 0 ? (
            <div className="rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-4 text-center text-xs text-neutral-500 dark:text-neutral-400">
              No activity recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-neutral-50 dark:bg-neutral-900/70 border-b border-neutral-200 dark:border-neutral-800 text-[11px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    <th className="py-2.5 px-3 font-medium">Time</th>
                    <th className="py-2.5 px-3 font-medium">User</th>
                    <th className="py-2.5 px-3 font-medium">Action</th>
                    <th className="py-2.5 px-3 font-medium">Building</th>
                    <th className="py-2.5 px-3 font-medium text-right">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {filteredAudit.slice(0, 20).map((log) => (
                    <tr
                      key={log.audit_id}
                      className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40"
                    >
                      <td className="py-2.5 px-3 font-mono text-[11px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap tabular-nums">
                        {log.created_at.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] font-medium text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                        {log.actor_role}
                      </td>
                      <td className="py-2.5 px-3 text-neutral-700 dark:text-neutral-200">
                        {log.action}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                        {log.facility_id ? formatBuildingName(log.facility_id) : 'All Buildings'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                        {log.status_code < 400 ? 'Success' : 'Error'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
