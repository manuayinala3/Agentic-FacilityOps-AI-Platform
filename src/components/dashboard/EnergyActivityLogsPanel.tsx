import { useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  Mail,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useEnergyDashboard } from '../../context/EnergyDashboardContext';

interface TelemetryAnomalyRow {
  energy_id: string;
  timestamp: string;
  predicted_type?: string;
  severity?: string;
  explanation?: string;
  electricity_usage?: number;
  hvac_kw?: number;
  lighting_kw?: number;
  equipment_kw?: number;
}

export function EnergyActivityLogsPanel() {
  const {
    activeBuildingId,
    activeBuildingMeta,
    notificationLogs,
    openDeptDirectory,
  } = useEnergyDashboard();

  const [anomalies, setAnomalies] = useState<TelemetryAnomalyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [logTab, setLogTab] = useState<'all' | 'telemetry' | 'emails'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/energy/anomalies?facility_id=${encodeURIComponent(activeBuildingId)}`)
      .then((res) => {
        if (!res.ok) throw new Error('Unable to load energy telemetry logs.');
        return res.json();
      })
      .then((data: { anomalies?: TelemetryAnomalyRow[] }) => {
        if (!cancelled) {
          setAnomalies(Array.isArray(data.anomalies) ? data.anomalies : []);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not fetch energy logs.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeBuildingId]);

  const energyEmailLogs = useMemo(
    () =>
      notificationLogs.filter(
        (l) =>
          l.department_type === 'ENERGY' &&
          l.payload_type !== 'MAINTENANCE_TICKET'
      ),
    [notificationLogs]
  );

  const filteredAnomalies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return anomalies.filter((item) => {
      if (!q) return true;
      return `${item.energy_id} ${item.predicted_type || ''} ${item.severity || ''} ${item.explanation || ''} ${item.timestamp}`
        .toLowerCase()
        .includes(q);
    });
  }, [anomalies, searchQuery]);

  const filteredEmails = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return energyEmailLogs.filter((item) => {
      if (!q) return true;
      return `${item.subject} ${item.recipient_name} ${item.recipient_email} ${item.payload_type} ${item.sent_at}`
        .toLowerCase()
        .includes(q);
    });
  }, [energyEmailLogs, searchQuery]);

  const showTelemetry = logTab === 'all' || logTab === 'telemetry';
  const showEmails = logTab === 'all' || logTab === 'emails';

  return (
    <section className="bg-white dark:bg-[#141923] rounded-xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-[#2B4C7E] dark:text-[#7BA6E0]" />
            <h2 className="font-display font-semibold text-sm text-neutral-900 dark:text-neutral-100">
              Energy Telemetry &amp; Dispatch Logs — {activeBuildingMeta.shortName}
            </h2>
          </div>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            SQLite anomaly detector history and Energy Manager notification audit trail
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Filter energy logs"
            className="inline-flex items-center gap-0.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 p-0.5 border border-neutral-200 dark:border-neutral-800"
          >
            {(
              [
                { key: 'all', label: 'All Logs' },
                { key: 'telemetry', label: `Detector (${anomalies.length})` },
                { key: 'emails', label: `Dispatched (${energyEmailLogs.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setLogTab(tab.key)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  logTab === tab.key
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
              aria-label="Search energy logs"
              className="h-8 pl-8 pr-7 w-44 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] text-xs text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-[#2B4C7E]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear log search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => openDeptDirectory('logs')}
            className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Mail className="w-3.5 h-3.5 text-[#2B4C7E] dark:text-[#7BA6E0]" />
            <span>Open Email Audit Drawer</span>
          </button>
        </div>
      </div>

      {loading && anomalies.length === 0 ? (
        <div className="space-y-2">
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="h-12 rounded-lg bg-neutral-100 dark:bg-neutral-800/60 animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/30 p-4 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      ) : (
        <div className="space-y-5">
          {showTelemetry && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-neutral-900 dark:text-neutral-100">
                  <Sparkles className="w-3.5 h-3.5 text-[#2B4C7E] dark:text-[#7BA6E0]" />
                  <span>14-Day Telemetry Anomaly Detector Log ({filteredAnomalies.length})</span>
                </span>
              </div>

              {filteredAnomalies.length === 0 ? (
                <div className="rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-5 text-center text-xs text-neutral-500 dark:text-neutral-400">
                  No detector log entries match the current search.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-neutral-50 dark:bg-neutral-900/70 border-b border-neutral-200 dark:border-neutral-800 text-[11px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                        <th className="py-2.5 px-3 font-medium">Timestamp</th>
                        <th className="py-2.5 px-3 font-medium">Record ID</th>
                        <th className="py-2.5 px-3 font-medium">Detected Type</th>
                        <th className="py-2.5 px-3 font-medium">Severity</th>
                        <th className="py-2.5 px-3 font-medium text-right">Usage</th>
                        <th className="py-2.5 px-3 font-medium">Explanation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                      {filteredAnomalies.slice(0, 15).map((row) => (
                        <tr
                          key={`${row.energy_id}-${row.timestamp}`}
                          className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40"
                        >
                          <td className="py-2.5 px-3 font-mono text-[11px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap tabular-nums">
                            {row.timestamp.slice(0, 19).replace('T', ' ')}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] font-semibold text-[#2B4C7E] dark:text-[#7BA6E0] whitespace-nowrap">
                            {row.energy_id}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                            {(row.predicted_type || 'POWER_DRIFT').replace(/_/g, ' ')}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] font-semibold whitespace-nowrap">
                            <span
                              className={
                                (row.severity || '').toUpperCase() === 'CRITICAL'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : (row.severity || '').toUpperCase() === 'HIGH'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-neutral-600 dark:text-neutral-300'
                              }
                            >
                              {(row.severity || 'MEDIUM').toUpperCase()}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                            {row.electricity_usage ?? '—'} kWh
                          </td>
                          <td className="py-2.5 px-3 text-neutral-600 dark:text-neutral-300 max-w-md truncate">
                            {row.explanation || 'Multivariate telemetry anomaly flagged.'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {showEmails && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                Dispatched Energy Alerts &amp; Reports ({filteredEmails.length})
              </div>

              {filteredEmails.length === 0 ? (
                <div className="rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 p-5 text-center text-xs text-neutral-500 dark:text-neutral-400">
                  No Energy alert or report emails logged yet.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-800">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-neutral-50 dark:bg-neutral-900/70 border-b border-neutral-200 dark:border-neutral-800 text-[11px] uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                        <th className="py-2.5 px-3 font-medium">Time Sent</th>
                        <th className="py-2.5 px-3 font-medium">Recipient</th>
                        <th className="py-2.5 px-3 font-medium">Type</th>
                        <th className="py-2.5 px-3 font-medium">Subject</th>
                        <th className="py-2.5 px-3 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                      {filteredEmails.slice(0, 12).map((log) => (
                        <tr
                          key={log.log_id}
                          className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40"
                        >
                          <td className="py-2.5 px-3 font-mono text-[11px] text-neutral-500 dark:text-neutral-400 whitespace-nowrap tabular-nums">
                            {log.sent_at.slice(0, 19).replace('T', ' ')}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-medium text-neutral-900 dark:text-neutral-100">
                              {log.recipient_name}
                            </div>
                            <div className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400">
                              {log.recipient_email}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-[#2B4C7E] dark:text-[#7BA6E0] whitespace-nowrap">
                            {log.payload_type}
                          </td>
                          <td className="py-2.5 px-3 text-neutral-700 dark:text-neutral-200 max-w-md truncate">
                            {log.subject}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            {log.status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
