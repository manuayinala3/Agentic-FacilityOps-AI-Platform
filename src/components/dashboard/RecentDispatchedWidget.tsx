import { ArrowUpRight, CheckCircle2, Mail, XCircle } from 'lucide-react';
import { useEnergyDashboard } from '../../context/EnergyDashboardContext';

const PAYLOAD_LABELS: Record<string, string> = {
  ALERT: 'Energy Alert',
  REPORT: 'Energy Report',
};

const DEPT_LABELS: Record<string, string> = {
  ENERGY: 'Energy',
};

export function RecentDispatchedWidget() {
  const { notificationLogs, openDeptDirectory } = useEnergyDashboard();

  const recentLogs = notificationLogs
    .filter((l) => l.department_type === 'ENERGY' && l.payload_type !== 'MAINTENANCE_TICKET')
    .slice(0, 5);

  return (
    <section className="bg-white dark:bg-nocCard rounded-2xl border border-slate-200/80 dark:border-nocBorder shadow-card p-5 transition-colors">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-royalBlue dark:text-blue-400 flex items-center justify-center">
            <Mail className="w-4 h-4" />
          </span>
          <div>
            <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
              Recent Sent Energy Emails &amp; Reports
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              History of energy alerts and Energy &amp; Power Reports emailed to your Energy Manager
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => openDeptDirectory('logs')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-nocBorder bg-slate-50 dark:bg-nocCardElevated hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-royalBlue dark:text-blue-400 cursor-pointer"
        >
          <span>View All Sent Emails</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {recentLogs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-nocBorder p-6 text-center text-xs text-slate-500 dark:text-slate-400">
          No energy emails sent yet. Click &ldquo;Email Energy Manager&rdquo; or &ldquo;Create Report&rdquo; to send one.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-nocBorder text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-4 font-semibold">Time Sent</th>
                <th className="py-2 pr-4 font-semibold">Sent To</th>
                <th className="py-2 pr-4 font-semibold">Type</th>
                <th className="py-2 pr-4 font-semibold">Subject</th>
                <th className="py-2 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentLogs.map((log) => (
                <tr
                  key={log.log_id}
                  onClick={() => openDeptDirectory('logs')}
                  className="hover:bg-slate-50 dark:hover:bg-nocCardElevated/40 cursor-pointer transition-colors"
                >
                  <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                    {log.sent_at.slice(0, 19).replace('T', ' ')}
                  </td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">
                    <span className="font-semibold text-slateDark dark:text-white">
                      {log.recipient_name}
                    </span>
                    <span className="ml-1.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      ({DEPT_LABELS[log.department_type] || log.department_type}) · {log.recipient_email}
                    </span>
                  </td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">
                    <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-nocCardElevated text-slateDark dark:text-slate-200">
                      {PAYLOAD_LABELS[log.payload_type] || log.payload_type}
                    </span>
                  </td>
                  <td className="py-2.5 pr-4 text-slate-700 dark:text-slate-200 max-w-md truncate">
                    {log.subject}
                  </td>
                  <td className="py-2.5 text-right whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full ${
                        log.status === 'SENT'
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-950/60 text-roseRed dark:text-rose-300'
                      }`}
                    >
                      {log.status === 'SENT' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <XCircle className="w-3 h-3" />
                      )}
                      {log.status === 'SENT' ? 'Sent' : 'Failed'} ·{' '}
                      {log.delivery_mode === 'SANDBOX' ? 'Test Mode' : 'Gmail SMTP'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
