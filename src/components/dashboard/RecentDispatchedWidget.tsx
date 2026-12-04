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
    <section className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 flex items-center justify-center">
            <Mail className="w-4 h-4" />
          </span>
          <div>
            <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
              Recent Sent Energy Emails &amp; Reports
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              History of energy alerts and reports emailed to your Energy Manager
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => openDeptDirectory('logs')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer"
        >
          <span>View All Sent Emails</span>
          <ArrowUpRight className="w-3.5 h-3.5 text-neutral-400" />
        </button>
      </div>

      {recentLogs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-6 text-center text-xs text-neutral-500 dark:text-neutral-400">
          No energy emails sent yet. Click &ldquo;Email Energy Manager&rdquo; or &ldquo;Create Report&rdquo; to send one.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400">
                <th className="py-2 pr-4 font-medium">Time Sent</th>
                <th className="py-2 pr-4 font-medium">Sent To</th>
                <th className="py-2 pr-4 font-medium">Type</th>
                <th className="py-2 pr-4 font-medium">Subject</th>
                <th className="py-2 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {recentLogs.map((log) => (
                <tr
                  key={log.log_id}
                  onClick={() => openDeptDirectory('logs')}
                  className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40 cursor-pointer transition-colors"
                >
                  <td className="py-2.5 pr-4 font-mono text-[11px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap tabular-nums">
                    {log.sent_at.slice(0, 19).replace('T', ' ')}
                  </td>
                  <td className="py-2.5 pr-4 whitespace-nowrap">
                    <span className="font-medium text-neutral-900 dark:text-neutral-100">
                      {log.recipient_name}
                    </span>
                    <span className="ml-1.5 font-mono text-[10px] text-neutral-500 dark:text-neutral-400">
                      ({DEPT_LABELS[log.department_type] || log.department_type}) · {log.recipient_email}
                    </span>
                  </td>
                  <td className="py-2.5 pr-4 whitespace-nowrap font-mono text-[11px] text-neutral-600 dark:text-neutral-300">
                    {PAYLOAD_LABELS[log.payload_type] || log.payload_type}
                  </td>
                  <td className="py-2.5 pr-4 text-neutral-700 dark:text-neutral-200 max-w-md truncate">
                    {log.subject}
                  </td>
                  <td className="py-2.5 text-right whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-mono font-medium ${
                        log.status === 'SENT'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {log.status === 'SENT' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5" />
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
