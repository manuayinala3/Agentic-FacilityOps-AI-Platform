import {
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Mail,
  Send,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  BUILDING_LIST,
  BUILDING_PROFILES,
  type BuildingId,
  useEnergyDashboard,
} from '../../context/EnergyDashboardContext';
import type {
  CompiledReportData,
  DateRangePreset,
  ReportDocumentFormat,
} from '../../types/operations';

const ENERGY_REPORT_META = {
  id: 'ENERGY_SUSTAINABILITY' as const,
  label: 'Energy & Power Report',
  shortDesc: 'Power used, cooling vs lights %, carbon saved, and saving tips',
  dept: 'ENERGY' as const,
  deptLabel: 'Energy Manager',
};

const DATE_RANGES: { id: DateRangePreset; label: string }[] = [
  { id: '24H', label: '24 Hours' },
  { id: '7D', label: '7 Days' },
  { id: '30D', label: '30 Days' },
  { id: 'Custom', label: 'Custom' },
];

const FORMAT_OPTIONS: { id: ReportDocumentFormat; label: string; ext: string }[] = [
  { id: 'pdf', label: 'PDF File', ext: '.pdf' },
  { id: 'docx', label: 'Word Doc', ext: '.docx' },
  { id: 'md', label: 'Text (.md)', ext: '.md' },
];

export function IsoReportModal() {
  const {
    reportModalOpen,
    setReportModalOpen,
    activeBuildingId,
    facilities,
    departmentHeads,
    anomalyResolved,
    hvacSetpoint,
    liveElectricityKwh,
    livePeakKw,
    showToast,
    requestEmailConfirmation,
  } = useEnergyDashboard();

  const reportType = ENERGY_REPORT_META.id;
  const [facilityId, setFacilityId] = useState<string>(activeBuildingId);
  const [dateRange, setDateRange] = useState<DateRangePreset>('24H');
  const [customStart, setCustomStart] = useState<string>('2026-11-01');
  const [customEnd, setCustomEnd] = useState<string>('2026-11-13');
  const [format, setFormat] = useState<ReportDocumentFormat>('pdf');
  const [selectedHeadId, setSelectedHeadId] = useState<string>('auto');

  const [preview, setPreview] = useState<CompiledReportData | null>(null);
  const [loadingPreview, setLoadingPreview] = useState<boolean>(false);
  const [downloading, setDownloading] = useState<boolean>(false);
  const [emailing, setEmailing] = useState<boolean>(false);

  // Sync modal selected building with the main dashboard active building when opened or switched
  useEffect(() => {
    if (reportModalOpen) {
      setFacilityId(activeBuildingId);
    }
  }, [reportModalOpen, activeBuildingId]);

  const selectedProfile =
    BUILDING_PROFILES[facilityId as BuildingId] || BUILDING_PROFILES['FAC-001'];
  const reportElectricityKwh =
    Math.round(selectedProfile.dailyMwh * 1000) -
    (facilityId === 'FAC-001' && anomalyResolved ? 70 : 0);
  const reportPeakKw =
    facilityId === 'FAC-001' && anomalyResolved
      ? 382
      : Math.max(...selectedProfile.baseSeries);

  useEffect(() => {
    if (!reportModalOpen) return;
    let cancelled = false;
    setLoadingPreview(true);

    fetch('/api/reports/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reportType,
        facilityId,
        dateRange,
        customStart,
        customEnd,
        liveOverrides: {
          anomalyResolved: facilityId === 'FAC-001' ? anomalyResolved : false,
          hvacSetpoint,
          electricityKwh: reportElectricityKwh,
          peakKw: reportPeakKw,
        },
      }),
    })
      .then((res) => res.json())
      .then((data: { report?: CompiledReportData }) => {
        if (!cancelled && data.report) {
          setPreview(data.report);
        }
      })
      .catch(() => {
        // handled smoothly by fallback UI
      })
      .finally(() => {
        if (!cancelled) setLoadingPreview(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    reportModalOpen,
    reportType,
    facilityId,
    dateRange,
    customStart,
    customEnd,
    anomalyResolved,
    hvacSetpoint,
    reportElectricityKwh,
    reportPeakKw,
  ]);

  if (!reportModalOpen) return null;

  const activeMeta = ENERGY_REPORT_META;
  const energyHeads = departmentHeads.filter((h) => h.department_type === 'ENERGY');
  const matchedHead =
    energyHeads.find((h) => h.facility_id === facilityId) || energyHeads[0];

  const buildingOptions =
    facilities.length > 0
      ? facilities
      : BUILDING_LIST.map((b) => ({ facility_id: b.id, name: b.label }));

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const res = await fetch('/api/reports/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportType,
          facilityId,
          dateRange,
          customStart,
          customEnd,
          format,
          liveOverrides: {
            anomalyResolved: facilityId === 'FAC-001' ? anomalyResolved : false,
            hvacSetpoint,
            electricityKwh: reportElectricityKwh,
            peakKw: reportPeakKw,
          },
        }),
      });
      if (!res.ok) {
        throw new Error('Failed to generate document file.');
      }
      const blob = await res.blob();
      const slug = `${reportType.toLowerCase()}-${facilityId.toLowerCase()}-${dateRange.toLowerCase()}.${format}`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = slug;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`Downloaded ${slug}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Download failed', true);
    } finally {
      setDownloading(false);
    }
  };

  const handleSendEmail = async () => {
    setEmailing(true);
    try {
      const slug = `${reportType.toLowerCase()}-${facilityId.toLowerCase()}-${dateRange.toLowerCase()}.${format}`;
      const explicitId =
        selectedHeadId !== 'auto' ? Number(selectedHeadId) : undefined;
      await requestEmailConfirmation({
        kind: 'REPORT',
        facilityId,
        departmentType: activeMeta.dept,
        payloadType: 'REPORT',
        subject: preview
          ? `${preview.title} — ${preview.facilityName} (${preview.periodLabel})`
          : `${activeMeta.label} — ${selectedProfile.shortName}`,
        summaryText:
          preview?.executiveSummary ||
          `Attached is the ${activeMeta.label} (${format.toUpperCase()}) for ${selectedProfile.label}.`,
        severity: 'INFO',
        kpis: preview?.kpis.map((k) => ({ label: k.label, value: k.value })),
        recommendations: preview?.recommendations,
        attachmentLabel: slug,
        explicitHeadId: explicitId,
        defaultHeadIds: explicitId ? [explicitId] : undefined,
        reportBody: {
          reportType,
          facilityId,
          dateRange,
          customStart,
          customEnd,
          format,
          explicitHeadId: explicitId,
          liveOverrides: {
            anomalyResolved: facilityId === 'FAC-001' ? anomalyResolved : false,
            hvacSetpoint,
            electricityKwh: reportElectricityKwh,
            peakKw: reportPeakKw,
          },
        },
        toastPrefix: activeMeta.label,
      });
    } finally {
      setEmailing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 dark:bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Create and Preview Building Report"
    >
      <div className="fixed inset-0" onClick={() => setReportModalOpen(false)} />

      <div className="relative z-10 w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-nocBorder flex items-center justify-between sticky top-0 bg-white dark:bg-nocCard z-20">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-royalBlue dark:text-blue-400 flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
                Create &amp; Preview Report
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Choose Building A, B, or C to view a summary, download a file, or email it to an
                Energy Manager
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReportModalOpen(false)}
            aria-label="Close report window"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slateDark dark:hover:text-white hover:bg-slate-100 dark:hover:bg-nocCardElevated cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Controls (5 Cols) */}
          <div className="lg:col-span-5 space-y-4">
            {/* Report Type (Milestone 1 Energy Report) */}
            <div>
              <div className="text-xs font-bold text-slateDark dark:text-white mb-2">
                1. Report Type
              </div>
              <div className="w-full text-left p-3 rounded-xl border border-royalBlue bg-blue-50/70 dark:bg-blue-950/40 flex items-start gap-2.5">
                <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 bg-royalBlue text-white">
                  <Zap className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slateDark dark:text-white">
                    {activeMeta.label}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {activeMeta.shortDesc}
                  </div>
                </div>
              </div>
            </div>

            {/* Building & Time Period */}
            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="block text-xs font-bold text-slateDark dark:text-white mb-1.5">
                  2. Choose Building
                </label>
                <select
                  value={facilityId}
                  onChange={(e) => setFacilityId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated px-3 py-2 text-xs text-slateDark dark:text-white"
                >
                  {buildingOptions.map((f) => (
                    <option key={f.facility_id} value={f.facility_id}>
                      {f.facility_id} · {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="text-xs font-bold text-slateDark dark:text-white mb-1.5">
                  3. Time Period
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {DATE_RANGES.map((dr) => (
                    <button
                      key={dr.id}
                      type="button"
                      onClick={() => setDateRange(dr.id)}
                      className={
                        dateRange === dr.id
                          ? 'py-1.5 px-2 rounded-lg text-xs font-semibold bg-royalBlue text-white cursor-pointer'
                          : 'py-1.5 px-2 rounded-lg text-xs font-medium bg-slate-100 dark:bg-nocCardElevated text-slate-600 dark:text-slate-300 cursor-pointer'
                      }
                    >
                      {dr.label}
                    </button>
                  ))}
                </div>
                {dateRange === 'Custom' && (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={customStart}
                      onChange={(e) => setCustomStart(e.target.value)}
                      className="rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated px-2.5 py-1.5 text-xs text-slateDark dark:text-white"
                    />
                    <input
                      type="date"
                      value={customEnd}
                      onChange={(e) => setCustomEnd(e.target.value)}
                      className="rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated px-2.5 py-1.5 text-xs text-slateDark dark:text-white"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* File Format */}
            <div>
              <div className="text-xs font-bold text-slateDark dark:text-white mb-1.5">
                4. File Type
              </div>
              <div className="grid grid-cols-3 gap-2">
                {FORMAT_OPTIONS.map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setFormat(fmt.id)}
                    className={
                      format === fmt.id
                        ? 'py-2 px-2.5 rounded-xl border-2 border-royalBlue bg-blue-50/70 dark:bg-blue-950/40 text-royalBlue dark:text-blue-300 text-xs font-bold cursor-pointer'
                        : 'py-2 px-2.5 rounded-xl border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated text-slate-600 dark:text-slate-300 text-xs font-medium cursor-pointer'
                    }
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Email Recipient */}
            <div className="rounded-xl border border-slate-200 dark:border-nocBorder bg-slate-50 dark:bg-nocCardElevated/50 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slateDark dark:text-white flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-royalBlue dark:text-blue-400" />
                  Send Email To
                </span>
                <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold">
                  Auto-Pick: {activeMeta.deptLabel}
                </span>
              </div>
              <select
                value={selectedHeadId}
                onChange={(e) => setSelectedHeadId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-1.5 text-xs text-slateDark dark:text-white"
              >
                <option value="auto">
                  {matchedHead
                    ? `Auto: ${matchedHead.head_name} (${matchedHead.email_address})`
                    : 'Auto: Energy Manager'}
                </option>
                {energyHeads.map((h) => (
                  <option key={h.head_id} value={String(h.head_id)}>
                    {h.head_name} · {h.role_title} ({h.email_address})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Right Live Report Preview (7 Cols) */}
          <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-nocBorder bg-slate-50 dark:bg-nocDarkCanvas p-5">
            {loadingPreview && !preview ? (
              <div className="flex-1 flex items-center justify-center py-20 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin mr-2" />
                Building your report preview...
              </div>
            ) : preview ? (
              <div className="space-y-4">
                {/* Preview Banner */}
                <div className="rounded-xl bg-white dark:bg-nocCard border border-slate-200 dark:border-nocBorder p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-[10px] font-bold text-royalBlue dark:text-blue-400 uppercase">
                        {preview.facilityId} · {preview.facilityName} · {preview.periodLabel}
                      </div>
                      <h3 className="font-display font-bold text-base text-slateDark dark:text-white mt-0.5">
                        {preview.title}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {preview.subtitle}
                      </p>
                    </div>
                    <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-800 shrink-0">
                      {format.toUpperCase()} READY
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mt-3">
                    {preview.executiveSummary}
                  </p>
                </div>

                {/* KPI Badges */}
                <div className="grid grid-cols-2 gap-2.5">
                  {preview.kpis.map((k) => (
                    <div
                      key={k.label}
                      className="rounded-xl bg-white dark:bg-nocCard border border-slate-200 dark:border-nocBorder p-3"
                    >
                      <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                        {k.label}
                      </div>
                      <div className="font-mono font-bold text-sm text-slateDark dark:text-white mt-0.5 tabular-nums">
                        {k.value}
                      </div>
                      {k.delta && (
                        <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                          {k.delta}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Preview Table */}
                {preview.tables[0] && (
                  <div className="rounded-xl bg-white dark:bg-nocCard border border-slate-200 dark:border-nocBorder overflow-hidden">
                    <div className="px-3.5 py-2 border-b border-slate-200 dark:border-nocBorder text-xs font-bold text-slateDark dark:text-white">
                      {preview.tables[0].title}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-[11px]">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-nocCardElevated text-slate-500 dark:text-slate-400">
                            {preview.tables[0].columns.map((c) => (
                              <th key={c} className="py-2 px-3 font-semibold whitespace-nowrap">
                                {c}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {preview.tables[0].rows.slice(0, 4).map((r, rIdx) => (
                            <tr key={rIdx} className="text-slate-700 dark:text-slate-200">
                              {r.map((val, cIdx) => (
                                <td key={cIdx} className="py-2 px-3">
                                  {val}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Recommendations */}
                <div className="rounded-xl bg-white dark:bg-nocCard border border-slate-200 dark:border-nocBorder p-3.5">
                  <div className="text-xs font-bold text-slateDark dark:text-white mb-2">
                    Suggested Next Steps
                  </div>
                  <ul className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                    {preview.recommendations.map((rec, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emeraldAccent shrink-0 mt-0.5" />
                        <span>{rec}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : null}

            {/* Action Buttons */}
            <div className="mt-5 pt-4 border-t border-slate-200 dark:border-nocBorder flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                disabled={downloading}
                onClick={() => void handleDownload()}
                className="flex-1 inline-flex items-center justify-center gap-2 border border-slate-300 dark:border-nocBorder bg-white dark:bg-nocCard hover:bg-slate-100 dark:hover:bg-slate-800 text-slateDark dark:text-white text-xs font-bold py-2.5 px-4 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                {downloading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4 text-royalBlue dark:text-blue-400" />
                )}
                <span>Download File ({format.toUpperCase()})</span>
              </button>

              <button
                type="button"
                disabled={emailing}
                onClick={() => void handleSendEmail()}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-royalBlue hover:bg-blue-700 text-white text-xs font-bold py-2.5 px-4 rounded-xl shadow-sm transition-colors cursor-pointer disabled:opacity-50"
              >
                {emailing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>Email to Energy Manager</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
