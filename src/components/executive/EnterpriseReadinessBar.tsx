import { useState } from 'react';
import {
  FileText,
  History,
  Layers,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { formatBuildingName } from '../navigation/milestoneViews';
import type {
  EnterpriseAuditLogRecord,
  EnterpriseStatusResponse,
  M4ReportHistoryRecord,
} from '../../types/costExecutive';

interface EnterpriseReadinessBarProps {
  enterpriseStatus: EnterpriseStatusResponse | null;
  reportHistory: M4ReportHistoryRecord[];
  auditLogs: EnterpriseAuditLogRecord[];
  generatingUnifiedReport: boolean;
  onGenerateUnifiedReport: () => Promise<void>;
  onOpenReportModal: () => void;
}

export function EnterpriseReadinessBar({
  enterpriseStatus,
  reportHistory,
  auditLogs,
  generatingUnifiedReport,
  onGenerateUnifiedReport,
  onOpenReportModal,
}: EnterpriseReadinessBarProps) {
  const [activePanel, setActivePanel] = useState<'none' | 'reports' | 'audit'>('none');

  const togglePanel = (panel: 'reports' | 'audit') => {
    setActivePanel((prev) => (prev === panel ? 'none' : panel));
  };

  return (
    <section className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-3.5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </span>
          <div>
            <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
              Unified Intelligence Reports &amp; Governance
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono tabular-nums mt-0.5">
              {enterpriseStatus
                ? `SQLite ${enterpriseStatus.db_wal_mode ? 'WAL' : 'Standard'} · RBAC ${
                    enterpriseStatus.auth_enabled ? 'Enforced' : 'Open Preview'
                  } · Rate Limit ${enterpriseStatus.rate_limit.max_requests}/min · ${
                    enterpriseStatus.audit_log_count
                  } audit entries`
                : 'Loading governance configuration...'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={generatingUnifiedReport}
            onClick={() => void onGenerateUnifiedReport()}
            className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg bg-[#2B4C7E] hover:bg-[#223D66] text-white text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {generatingUnifiedReport ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Layers className="w-3.5 h-3.5" />
            )}
            <span>
              {generatingUnifiedReport
                ? 'Compiling M1–M4 Snapshot...'
                : 'Compile Unified Report'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenReportModal}
            className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <FileText className="w-3.5 h-3.5 text-[#2B4C7E] dark:text-[#7BA6E0]" />
            <span>Export PDF / Word / JSON</span>
          </button>

          <button
            type="button"
            onClick={() => togglePanel('reports')}
            className={`h-8 inline-flex items-center gap-1.5 px-3 rounded-lg border text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              activePanel === 'reports'
                ? 'border-[#2B4C7E] bg-[#2B4C7E]/5 dark:border-[#7BA6E0] dark:bg-[#2B4C7E]/15 text-[#2B4C7E] dark:text-[#7BA6E0]'
                : 'border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] text-neutral-800 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Report History ({reportHistory.length})</span>
          </button>

          <button
            type="button"
            onClick={() => togglePanel('audit')}
            className={`h-8 inline-flex items-center gap-1.5 px-3 rounded-lg border text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              activePanel === 'audit'
                ? 'border-[#2B4C7E] bg-[#2B4C7E]/5 dark:border-[#7BA6E0] dark:bg-[#2B4C7E]/15 text-[#2B4C7E] dark:text-[#7BA6E0]'
                : 'border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] text-neutral-800 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Audit Log ({auditLogs.length})</span>
          </button>
        </div>
      </div>

      {activePanel === 'reports' && (
        <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800">
          {reportHistory.length === 0 ? (
            <div className="rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-4 text-center text-xs text-neutral-500 dark:text-neutral-400">
              No archived Facility Intelligence reports yet. Click &ldquo;Compile Unified Report&rdquo; to save a snapshot.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[11px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    <th className="py-2 pr-4 font-medium">Generated</th>
                    <th className="py-2 pr-4 font-medium">Report Type</th>
                    <th className="py-2 pr-4 font-medium">Scope &amp; Format</th>
                    <th className="py-2 font-medium">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                  {reportHistory.slice(0, 8).map((r) => (
                    <tr key={r.report_id}>
                      <td className="py-2 pr-4 font-mono text-[11px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap tabular-nums">
                        {r.created_at.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="py-2 pr-4 font-medium text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                        {r.title}
                      </td>
                      <td className="py-2 pr-4 font-mono text-[11px] text-[#2B4C7E] dark:text-[#7BA6E0] whitespace-nowrap">
                        {formatBuildingName(r.facility_id)} · {r.date_range} · {r.format.toUpperCase()}
                      </td>
                      <td className="py-2 text-neutral-600 dark:text-neutral-300 max-w-md truncate">
                        {r.executive_summary}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activePanel === 'audit' && (
        <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800">
          {auditLogs.length === 0 ? (
            <div className="rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-4 text-center text-xs text-neutral-500 dark:text-neutral-400">
              No governance audit events recorded yet. Actions like cost execution and orchestration will appear here.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[11px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    <th className="py-2 pr-4 font-medium">Timestamp</th>
                    <th className="py-2 pr-4 font-medium">Role</th>
                    <th className="py-2 pr-4 font-medium">Action</th>
                    <th className="py-2 pr-4 font-medium">Route &amp; Facility</th>
                    <th className="py-2 text-right font-medium">HTTP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                  {auditLogs.slice(0, 10).map((log) => (
                    <tr key={log.audit_id}>
                      <td className="py-2 pr-4 font-mono text-[11px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap tabular-nums">
                        {log.created_at.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="py-2 pr-4 font-mono text-[11px] font-medium text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                        {log.actor_role}
                      </td>
                      <td className="py-2 pr-4 text-neutral-700 dark:text-neutral-300">
                        {log.action}
                      </td>
                      <td className="py-2 pr-4 font-mono text-[11px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                        {log.method} {log.path}
                        {log.facility_id ? ` · ${formatBuildingName(log.facility_id)}` : ''}
                      </td>
                      <td className="py-2 text-right font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {log.status_code}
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
