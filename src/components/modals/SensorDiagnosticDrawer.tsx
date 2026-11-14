import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { useFacilitySimulation } from '../../context/FacilitySimulationContext';
import { StatusBadge } from '../ui/StatusBadge';

export function SensorDiagnosticDrawer() {
  const {
    selectedSensorId,
    setSelectedSensorId,
    sensors,
    sites,
    acknowledgeSensorFault,
    resolveSensorFault,
  } = useFacilitySimulation();

  const sensor = sensors.find((s) => s.id === selectedSensorId) || null;
  if (!sensor) return null;

  const site = sites.find((s) => s.id === sensor.siteId);
  const minHist = Math.min(...sensor.history, sensor.minLimit);
  const maxHist = Math.max(...sensor.history, sensor.maxLimit);
  const range = maxHist - minHist || 1;

  const points = sensor.history
    .map((val, idx) => {
      const x = (idx / (sensor.history.length - 1)) * 320;
      const y = 90 - ((val - minHist) / range) * 76;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const isFaultOrWarning =
    sensor.state === 'Fault Detected' || sensor.state === 'Load Throttling';

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/25 backdrop-blur-[3px]">
      <div className="fixed inset-0" onClick={() => setSelectedSensorId(null)} />
      <aside
        className="relative z-10 w-full max-w-md bg-white h-full border-l border-[#CBD5E1] shadow-2xl flex flex-col"
        aria-label="Sensor register diagnostics"
      >
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-3">
          <div>
            <div className="font-mono text-[11px] font-medium text-[#64748B]">
              {sensor.register} · {sensor.protocol}
            </div>
            <h2 className="mt-0.5 font-display text-[17px] font-semibold text-[#0F172A]">
              {sensor.name}
            </h2>
            <div className="mt-1 text-[12px] text-[#64748B]">
              {site?.name} · {sensor.location}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedSensorId(null)}
            aria-label="Close diagnostic drawer"
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <div className="flex items-center justify-between">
            <StatusBadge state={sensor.state} />
            <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
              Polled {sensor.lastUpdated}
            </span>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 grid grid-cols-3 gap-3">
            <div>
              <div className="text-[11px] text-[#64748B]">Live Reading</div>
              <div className="mt-0.5 font-mono text-[20px] font-semibold text-[#0F172A] tabular-nums">
                {sensor.value.toFixed(1)}
                <span className="text-[12px] font-normal text-[#64748B] ml-1">{sensor.unit}</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#64748B]">Baseline Target</div>
              <div className="mt-0.5 font-mono text-[16px] font-medium text-[#0F172A] tabular-nums">
                {sensor.baselineValue.toFixed(1)} {sensor.unit}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#64748B]">Delta Variance</div>
              <div
                className={`mt-0.5 font-mono text-[16px] font-semibold tabular-nums ${
                  sensor.deltaPct > 15
                    ? 'text-[#E11D48]'
                    : sensor.deltaPct < 0
                    ? 'text-[#10B981]'
                    : 'text-[#0F172A]'
                }`}
              >
                {sensor.deltaPct > 0 ? `+${sensor.deltaPct}%` : `${sensor.deltaPct}%`}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[12px] font-semibold text-[#0F172A]">
                Rolling 12-Sample Register Trace
              </span>
              <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                Bounds: {sensor.minLimit}–{sensor.maxLimit} {sensor.unit}
              </span>
            </div>
            <svg viewBox="0 0 320 96" className="w-full h-24 overflow-visible">
              <line x1="0" y1="14" x2="320" y2="14" stroke="#E2E8F0" strokeDasharray="3 3" />
              <line x1="0" y1="84" x2="320" y2="84" stroke="#E2E8F0" strokeDasharray="3 3" />
              <polyline
                fill="none"
                stroke={sensor.state === 'Fault Detected' ? '#E11D48' : '#2563EB'}
                strokeWidth="2.2"
                points={points}
              />
            </svg>
          </div>

          {sensor.diagnosticNote && (
            <div
              className={`rounded-xl border p-4 text-[12px] leading-relaxed ${
                sensor.state === 'Fault Detected'
                  ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#881337]'
                  : 'bg-[#FFFBEB] border-[#FDE68A] text-[#78350F]'
              }`}
            >
              <div className="flex items-center gap-1.5 font-semibold mb-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Diagnostic Finding</span>
              </div>
              {sensor.diagnosticNote}
            </div>
          )}

          <div className="rounded-xl border border-[#E2E8F0] p-4 space-y-2 text-[12px]">
            <div className="font-semibold text-[#0F172A]">Register Envelope & Metadata</div>
            <div className="flex justify-between py-1 border-b border-[#E2E8F0]">
              <span className="text-[#64748B]">Subsystem Domain</span>
              <span className="font-medium text-[#0F172A]">{sensor.subsystem}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#E2E8F0]">
              <span className="text-[#64748B]">Safe Low Limit</span>
              <span className="font-mono tabular-nums">
                {sensor.minLimit} {sensor.unit}
              </span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-[#64748B]">Safe High Limit</span>
              <span className="font-mono tabular-nums">
                {sensor.maxLimit} {sensor.unit}
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-end gap-2.5">
          {isFaultOrWarning ? (
            <>
              <button
                type="button"
                onClick={() => acknowledgeSensorFault(sensor.id)}
                className="h-9 px-3.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[12px] font-medium text-[#0F172A] transition-colors"
              >
                Acknowledge Dispatch
              </button>
              <button
                type="button"
                onClick={() => {
                  resolveSensorFault(sensor.id);
                  setSelectedSensorId(null);
                }}
                className="h-9 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Calibrate & Clear Fault</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setSelectedSensorId(null)}
              className="h-9 px-4 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[12px] font-medium text-[#0F172A] transition-colors"
            >
              Close Diagnostics
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
