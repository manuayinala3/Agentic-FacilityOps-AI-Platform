import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useFacilitySimulation } from '../context/FacilitySimulationContext';
import { Subsystem } from '../types/facility';

function MiniSparkline({ values, isFault }: { values: number[]; isFault: boolean }) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * 72;
      const y = 20 - ((v - min) / span) * 16;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox="0 0 72 22" className="w-[72px] h-[22px] overflow-visible ml-auto">
      <polyline
        fill="none"
        stroke={isFault ? '#E11D48' : '#2563EB'}
        strokeWidth="1.6"
        points={pts}
      />
    </svg>
  );
}

export function SensorStreamView() {
  const {
    filteredSensors,
    sites,
    isStreaming,
    toggleStreaming,
    setSelectedSensorId,
  } = useFacilitySimulation();

  const [query, setQuery] = useState('');
  const [subsystem, setSubsystem] = useState<'All' | Subsystem>('All');
  const [alertsOnly, setAlertsOnly] = useState(false);

  const visibleSensors = useMemo(() => {
    const q = query.trim().toLowerCase();
    return filteredSensors.filter((s) => {
      if (subsystem !== 'All' && s.subsystem !== subsystem) return false;
      if (alertsOnly && s.state !== 'Fault Detected' && s.state !== 'Load Throttling') {
        return false;
      }
      if (
        q &&
        !s.register.toLowerCase().includes(q) &&
        !s.name.toLowerCase().includes(q) &&
        !s.location.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [alertsOnly, filteredSensors, query, subsystem]);

  const faultCount = filteredSensors.filter((s) => s.state === 'Fault Detected').length;
  const warningCount = filteredSensors.filter((s) => s.state === 'Load Throttling').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[24px] font-semibold tracking-tight text-[#0F172A]">
            Live IoT Telemetry & Anomaly Stream
          </h1>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            Real-time BACnet/IP and Modbus TCP register polling · {faultCount} critical fault
            {faultCount === 1 ? '' : 's'} · {warningCount} load throttling alert
            {warningCount === 1 ? '' : 's'}
          </p>
        </div>

        <button
          type="button"
          onClick={toggleStreaming}
          className="h-9 px-3.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[12px] font-medium text-[#0F172A] transition-colors whitespace-nowrap self-start lg:self-auto"
        >
          {isStreaming ? 'Pause Stream Inspection' : 'Resume 2s Live Stream'}
        </button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="surface-card rounded-xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search register or zone..."
              className="w-full h-9 pl-8 pr-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[12px] text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#2563EB] focus:ring-[3px] focus:ring-[#2563EB]/15"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F1F5F9]">
            {(['All', 'Electricity', 'HVAC', 'Water', 'Carbon'] as const).map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => setSubsystem(sub)}
                className={`px-2.5 py-1 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                  subsystem === sub
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {sub}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setAlertsOnly((prev) => !prev)}
          className={`h-8 px-3 rounded-lg border text-[12px] font-medium transition-colors whitespace-nowrap self-start md:self-auto ${
            alertsOnly
              ? 'border-[#FECDD3] bg-[#FFF1F2] text-[#9F1239]'
              : 'border-[#E2E8F0] bg-white text-[#434655] hover:bg-[#F8FAFC]'
          }`}
        >
          {alertsOnly ? 'Showing Faults & Warnings' : 'Filter Faults & Warnings'}
        </button>
      </div>

      {/* High-Density Telemetry Table */}
      <section className="surface-card rounded-2xl overflow-hidden">
        {visibleSensors.length === 0 ? (
          <div className="p-10 text-center">
            <div className="text-[14px] font-semibold text-[#0F172A]">
              No telemetry registers match your filters
            </div>
            <p className="text-[12px] text-[#64748B] mt-1">
              Clear your search query or subsystem filter to restore the live register feed.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSubsystem('All');
                setAlertsOnly(false);
              }}
              className="mt-4 h-8 px-3.5 rounded-lg bg-[#2563EB] text-white text-[12px] font-medium"
            >
              Reset Register Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
                  <th className="py-2.5 px-4">Register</th>
                  <th className="py-2.5 px-3">Campus & Zone</th>
                  <th className="py-2.5 px-3">Subsystem</th>
                  <th className="py-2.5 px-3 text-right">Live Value</th>
                  <th className="py-2.5 px-3 text-right">Delta</th>
                  <th className="py-2.5 px-3 text-right">12-Sample Trace</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right">Polled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-[12px]">
                {visibleSensors.map((sen) => {
                  const site = sites.find((s) => s.id === sen.siteId);
                  return (
                    <tr
                      key={sen.id}
                      onClick={() => setSelectedSensorId(sen.id)}
                      className="h-10 hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                    >
                      <td className="px-4 whitespace-nowrap">
                        <div className="font-mono text-[11px] font-semibold text-[#0F172A]">
                          {sen.register}
                        </div>
                        <div className="text-[11px] text-[#64748B]">{sen.protocol}</div>
                      </td>
                      <td className="px-3">
                        <div className="font-medium text-[#0F172A]">{sen.name}</div>
                        <div className="text-[11px] text-[#64748B]">
                          {site?.shortCode} · {sen.location}
                        </div>
                      </td>
                      <td className="px-3 text-[#434655] whitespace-nowrap">{sen.subsystem}</td>
                      <td className="px-3 text-right font-mono font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                        {sen.value.toFixed(1)} {sen.unit}
                      </td>
                      <td
                        className={`px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                          sen.deltaPct > 15
                            ? 'text-[#E11D48] font-semibold'
                            : sen.deltaPct < 0
                            ? 'text-[#065F46]'
                            : 'text-[#64748B]'
                        }`}
                      >
                        {sen.deltaPct > 0 ? `+${sen.deltaPct}%` : `${sen.deltaPct}%`}
                      </td>
                      <td className="px-3 text-right">
                        <MiniSparkline
                          values={sen.history}
                          isFault={sen.state === 'Fault Detected'}
                        />
                      </td>
                      <td className="px-3 whitespace-nowrap">
                        <StatusBadge state={sen.state} />
                      </td>
                      <td className="px-4 text-right font-mono text-[11px] text-[#64748B] tabular-nums whitespace-nowrap">
                        {sen.lastUpdated}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
