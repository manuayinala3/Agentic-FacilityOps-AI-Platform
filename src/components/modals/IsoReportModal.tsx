import {
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Loader2,
  Mail,
  MapPin,
  Send,
  ShieldCheck,
  Wrench,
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
import {
  FACILITY_TELEMETRY_ZONES,
  type CompiledReportData,
  type DateRangePreset,
  type ReportDocumentFormat,
} from '../../types/operations';

type ModalReportType =
  | 'ENERGY_SUSTAINABILITY'
  | 'PREDICTIVE_MAINTENANCE'
  | 'SECURITY_OCCUPANCY';

const REPORT_TYPE_META: Record<
  ModalReportType,
  {
    id: ModalReportType;
    label: string;
    shortDesc: string;
    dept: 'ENERGY' | 'MAINTENANCE' | 'SECURITY';
    deptLabel: string;
  }
> = {
  SECURITY_OCCUPANCY: {
    id: 'SECURITY_OCCUPANCY',
    label: 'Occupancy & Physical Security',
    shortDesc: 'Space utilization, visitor activity, forecast accuracy, and access alerts',
    dept: 'SECURITY',
    deptLabel: 'Security & Occupancy Leads',
  },
  PREDICTIVE_MAINTENANCE: {
    id: 'PREDICTIVE_MAINTENANCE',
    label: 'Predictive Maintenance & Asset Health',
    shortDesc: 'Equipment reliability scores, 7-day failure outlook, and work orders',
    dept: 'MAINTENANCE',
    deptLabel: 'Maintenance Manager',
  },
  ENERGY_SUSTAINABILITY: {
    id: 'ENERGY_SUSTAINABILITY',
    label: 'Energy & Carbon Performance',
    shortDesc: 'Electricity usage, HVAC vs. lighting split, carbon reduction, and savings',
    dept: 'ENERGY',
    deptLabel: 'Energy Manager',
  },
};

const DATE_RANGES: { id: DateRangePreset; label: string }[] = [
  { id: '24H', label: '24 Hours' },
  { id: '7D', label: '7 Days' },
  { id: '30D', label: '30 Days' },
  { id: 'Custom', label: 'Custom' },
];

const FORMAT_OPTIONS: { id: ReportDocumentFormat; label: string; ext: string }[] = [
  { id: 'pdf', label: 'PDF Report', ext: '.pdf' },
  { id: 'docx', label: 'Word (.docx)', ext: '.docx' },
  { id: 'md', label: 'Markdown', ext: '.md' },
  { id: 'csv', label: 'CSV Logs', ext: '.csv' },
];

export function IsoReportModal() {
  const {
    activeMilestone,
    reportModalOpen,
    reportModalDefaultFormat,
    setReportModalOpen,
    activeBuildingId,
    maintenanceBuildingId,
    occupancyBuildingId,
    facilities,
    departmentHeads,
    anomalyResolved,
    hvacSetpoint,
    showToast,
    requestEmailConfirmation,
    openDeptDirectory,
  } = useEnergyDashboard();

  const [reportType, setReportType] = useState<ModalReportType>(
    activeMilestone === 'M3'
      ? 'SECURITY_OCCUPANCY'
      : activeMilestone === 'M2'
      ? 'PREDICTIVE_MAINTENANCE'
      : 'ENERGY_SUSTAINABILITY'
  );
  const [facilityId, setFacilityId] = useState<string>(
    activeMilestone === 'M3'
      ? occupancyBuildingId
      : activeMilestone === 'M2'
      ? maintenanceBuildingId
      : activeBuildingId
  );
  const [dateRange, setDateRange] = useState<DateRangePreset>('24H');
  const [customStart, setCustomStart] = useState<string>('2026-11-01');
  const [customEnd, setCustomEnd] = useState<string>('2026-11-28');
  const [format, setFormat] = useState<ReportDocumentFormat>(reportModalDefaultFormat || 'pdf');
  const [selectedZones, setSelectedZones] = useState<string[]>([]);
  const [selectedHeadId, setSelectedHeadId] = useState<string>('auto');

  const [preview, setPreview] = useState<CompiledReportData | null>(null);
  const [loadingPreview, setLoadingPreview] = useState<boolean>(false);
  const [downloading, setDownloading] = useState<boolean>(false);
  const [emailing, setEmailing] = useState<boolean>(false);

  // Sync report type, building scope, and default export format whenever modal opens
  useEffect(() => {
    if (reportModalOpen) {
      const nextType: ModalReportType =
        activeMilestone === 'M3'
          ? 'SECURITY_OCCUPANCY'
          : activeMilestone === 'M2'
          ? 'PREDICTIVE_MAINTENANCE'
          : 'ENERGY_SUSTAINABILITY';
      setReportType(nextType);
      setFacilityId(
        activeMilestone === 'M3'
          ? occupancyBuildingId
          : activeMilestone === 'M2'
          ? maintenanceBuildingId
          : activeBuildingId
      );
      setDateRange(activeMilestone === 'M2' ? '7D' : '24H');
      setFormat(reportModalDefaultFormat || 'pdf');
      setSelectedHeadId('auto');
    }
  }, [
    reportModalOpen,
    reportModalDefaultFormat,
    activeMilestone,
    activeBuildingId,
    maintenanceBuildingId,
    occupancyBuildingId,
  ]);

  const handleSelectReportType = (nextType: ModalReportType) => {
    setReportType(nextType);
    setSelectedHeadId('auto');
    if (nextType === 'ENERGY_SUSTAINABILITY' && facilityId === 'ALL') {
      setFacilityId(activeBuildingId);
    }
  };

  const toggleZoneFilter = (zoneId: string) => {
    setSelectedZones((prev) =>
      prev.includes(zoneId) ? prev.filter((z) => z !== zoneId) : [...prev, zoneId]
    );
  };

  const applyCriticalZonesPreset = () => {
    setSelectedZones(['HVAC Core', 'Server Room']);
  };

  const clearZoneFilter = () => {
    setSelectedZones([]);
  };

  const isAllScope = facilityId === 'ALL';
  const selectedProfile =
    BUILDING_PROFILES[facilityId as BuildingId] || BUILDING_PROFILES['FAC-001'];
  const scopeLabel = isAllScope
    ? 'All Buildings (Building A, B & C)'
    : selectedProfile.label;
  const scopeShortName = isAllScope ? 'All Buildings' : selectedProfile.shortName;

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
        zones: selectedZones,
        liveOverrides:
          reportType === 'ENERGY_SUSTAINABILITY'
            ? {
                anomalyResolved: facilityId === 'FAC-001' ? anomalyResolved : false,
                hvacSetpoint,
                electricityKwh: reportElectricityKwh,
                peakKw: reportPeakKw,
              }
            : undefined,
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
    selectedZones,
    anomalyResolved,
    hvacSetpoint,
    reportElectricityKwh,
    reportPeakKw,
  ]);

  if (!reportModalOpen) return null;

  const activeMeta = REPORT_TYPE_META[reportType];
  const deptHeads = departmentHeads.filter((h) => h.department_type === activeMeta.dept);
  const matchedHead =
    (isAllScope
      ? deptHeads.find((h) => h.auto_send_scheduled_reports)
      : deptHeads.find((h) => h.facility_id === facilityId)) || deptHeads[0];

  const buildingOptions =
    facilities.length > 0
      ? facilities
      : BUILDING_LIST.map((b) => ({ facility_id: b.id, name: b.label }));

  const buildDownloadSlug = () => {
    const base = `${reportType.toLowerCase()}-${facilityId.toLowerCase()}-${dateRange.toLowerCase()}`;
    if (selectedZones.length === 0) return `${base}.${format}`;
    const zoneTag = selectedZones
      .map((z) => z.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''))
      .filter(Boolean)
      .slice(0, 3)
      .join('-');
    return zoneTag ? `${base}-${zoneTag}.${format}` : `${base}.${format}`;
  };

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
          zones: selectedZones,
          format,
          liveOverrides:
            reportType === 'ENERGY_SUSTAINABILITY'
              ? {
                  anomalyResolved: facilityId === 'FAC-001' ? anomalyResolved : false,
                  hvacSetpoint,
                  electricityKwh: reportElectricityKwh,
                  peakKw: reportPeakKw,
                }
              : undefined,
        }),
      });
      if (!res.ok) {
        throw new Error('Failed to generate document file.');
      }
      const blob = await res.blob();
      const slug = buildDownloadSlug();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = slug;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(
        selectedZones.length > 0
          ? `Downloaded ${slug} (${selectedZones.length} filtered zone${selectedZones.length > 1 ? 's' : ''})`
          : `Downloaded ${slug}`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Download failed', true);
    } finally {
      setDownloading(false);
    }
  };

  const handleSendEmail = async () => {
    setEmailing(true);
    try {
      const slug = buildDownloadSlug();
      const explicitId =
        selectedHeadId !== 'auto' ? Number(selectedHeadId) : undefined;
      await requestEmailConfirmation({
        kind: 'REPORT',
        facilityId,
        departmentType: activeMeta.dept,
        payloadType: 'REPORT',
        subject: preview
          ? `${preview.title} — ${preview.facilityName} (${preview.periodLabel})`
          : `${activeMeta.label} — ${scopeShortName}`,
        summaryText:
          preview?.executiveSummary ||
          `Attached is the ${activeMeta.label} (${format.toUpperCase()}) for ${scopeLabel}.`,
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
          zones: selectedZones,
          format,
          explicitHeadId: explicitId,
          liveOverrides:
            reportType === 'ENERGY_SUSTAINABILITY'
              ? {
                  anomalyResolved: facilityId === 'FAC-001' ? anomalyResolved : false,
                  hvacSetpoint,
                  electricityKwh: reportElectricityKwh,
                  peakKw: reportPeakKw,
                }
              : undefined,
        },
        toastPrefix: activeMeta.label,
      });
    } finally {
      setEmailing(false);
    }
  };

  const isCsvMode = format === 'csv';
  const activeZoneSummary =
    selectedZones.length === 0
      ? `All ${FACILITY_TELEMETRY_ZONES.length} Zones`
      : selectedZones.join(', ');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 dark:bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Export Telemetry Logs and Facility Report"
    >
      <div className="fixed inset-0" onClick={() => setReportModalOpen(false)} />

      <div className="relative z-10 w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-nocBorder flex items-center justify-between sticky top-0 bg-white dark:bg-nocCard z-20">
          <div className="flex items-center gap-3">
            <span
              className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                isCsvMode
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                  : 'bg-blue-50 dark:bg-blue-950/60 text-royalBlue dark:text-blue-400'
              }`}
            >
              {isCsvMode ? (
                <FileSpreadsheet className="w-5 h-5" />
              ) : (
                <FileText className="w-5 h-5" />
              )}
            </span>
            <div>
              <h2 className="font-display font-bold text-base text-slateDark dark:text-white">
                {isCsvMode ? 'Export CSV Telemetry & Report' : 'Generate & Preview Facility Report'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Select facility scope, date range, and zones to preview, download, or email your{' '}
                {format.toUpperCase()} file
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
            {/* Report Type Selector */}
            <div>
              <div className="text-xs font-bold text-slateDark dark:text-white mb-2">
                1. Report Type
              </div>
              <div className="space-y-2">
                {(
                  [
                    'SECURITY_OCCUPANCY',
                    'PREDICTIVE_MAINTENANCE',
                    'ENERGY_SUSTAINABILITY',
                  ] as ModalReportType[]
                ).map((rtKey) => {
                  const meta = REPORT_TYPE_META[rtKey];
                  const isSelected = reportType === rtKey;
                  return (
                    <button
                      key={rtKey}
                      type="button"
                      onClick={() => handleSelectReportType(rtKey)}
                      className={`w-full text-left p-2.5 rounded-xl border flex items-start gap-2.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-royalBlue bg-blue-50/70 dark:bg-blue-950/40'
                          : 'border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated/40 hover:bg-slate-50 dark:hover:bg-nocCardElevated'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                          isSelected
                            ? 'bg-royalBlue text-white'
                            : 'bg-slate-100 dark:bg-nocCardElevated text-slate-500 dark:text-slate-300'
                        }`}
                      >
                        {rtKey === 'SECURITY_OCCUPANCY' ? (
                          <ShieldCheck className="w-3.5 h-3.5" />
                        ) : rtKey === 'PREDICTIVE_MAINTENANCE' ? (
                          <Wrench className="w-3.5 h-3.5" />
                        ) : (
                          <Zap className="w-3.5 h-3.5" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slateDark dark:text-white">
                          {meta.label}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {meta.shortDesc}
                        </div>
                      </div>
                    </button>
                  );
                })}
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
                  {(reportType === 'PREDICTIVE_MAINTENANCE' ||
                    reportType === 'SECURITY_OCCUPANCY' ||
                    isCsvMode) && (
                    <option value="ALL">ALL · All Buildings (Building A, B &amp; C)</option>
                  )}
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
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {FORMAT_OPTIONS.map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setFormat(fmt.id)}
                    className={
                      format === fmt.id
                        ? 'py-2 px-2 rounded-xl border-2 border-royalBlue bg-blue-50/70 dark:bg-blue-950/40 text-royalBlue dark:text-blue-300 text-xs font-bold cursor-pointer'
                        : 'py-2 px-2 rounded-xl border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCardElevated text-slate-600 dark:text-slate-300 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800'
                    }
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Telemetry Zone Filter */}
            <div className="rounded-xl border border-slate-200 dark:border-nocBorder bg-slate-50/80 dark:bg-nocCardElevated/40 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slateDark dark:text-white">
                  <Filter className="w-3.5 h-3.5 text-royalBlue dark:text-blue-400" />
                  <span>5. Filter Telemetry Logs by Zone</span>
                </div>
                <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-white dark:bg-nocCard border border-slate-200 dark:border-nocBorder text-slate-600 dark:text-slate-300">
                  {selectedZones.length === 0
                    ? `All ${FACILITY_TELEMETRY_ZONES.length} Zones`
                    : `${selectedZones.length} of ${FACILITY_TELEMETRY_ZONES.length} Selected`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={clearZoneFilter}
                  className={
                    selectedZones.length === 0
                      ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-royalBlue text-white cursor-pointer'
                      : 'px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white dark:bg-nocCard border border-slate-200 dark:border-nocBorder text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer'
                  }
                >
                  All Zones
                </button>
                <button
                  type="button"
                  onClick={applyCriticalZonesPreset}
                  className={
                    selectedZones.length === 2 &&
                    selectedZones.includes('HVAC Core') &&
                    selectedZones.includes('Server Room')
                      ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-600 text-white cursor-pointer'
                      : 'px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white dark:bg-nocCard border border-slate-200 dark:border-nocBorder text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer'
                  }
                >
                  HVAC Core + Server Room
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {FACILITY_TELEMETRY_ZONES.map((zone) => {
                  const isChecked = selectedZones.includes(zone.id);
                  return (
                    <button
                      key={zone.id}
                      type="button"
                      onClick={() => toggleZoneFilter(zone.id)}
                      aria-pressed={isChecked}
                      className={`text-left px-2.5 py-2 rounded-lg border flex items-start gap-2 transition-colors cursor-pointer ${
                        isChecked
                          ? 'border-royalBlue bg-blue-50/80 dark:bg-blue-950/40'
                          : 'border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard hover:bg-slate-50 dark:hover:bg-slate-800/80'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 mt-0.5 border ${
                          isChecked
                            ? 'bg-royalBlue border-royalBlue text-white'
                            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-nocCardElevated'
                        }`}
                      >
                        {isChecked && <Check className="w-3 h-3" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[11px] font-bold text-slateDark dark:text-white leading-tight">
                          {zone.label}
                        </span>
                        <span className="block text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {zone.subsystem}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Email Recipient */}
            <div className="rounded-xl border border-slate-200 dark:border-nocBorder bg-slate-50 dark:bg-nocCardElevated/50 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slateDark dark:text-white flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-royalBlue dark:text-blue-400" />
                  Send Email To
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setReportModalOpen(false);
                    openDeptDirectory('directory');
                  }}
                  className="text-[11px] font-semibold text-royalBlue dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                >
                  + Manage Manager Mails
                </button>
              </div>
              <select
                value={selectedHeadId}
                onChange={(e) => setSelectedHeadId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-nocBorder bg-white dark:bg-nocCard px-2.5 py-1.5 text-xs text-slateDark dark:text-white"
              >
                <option value="auto">
                  {matchedHead
                    ? `Auto: ${matchedHead.head_name} (${matchedHead.email_address})`
                    : `Auto: ${activeMeta.deptLabel}`}
                </option>
                {deptHeads.map((h) => (
                  <option key={h.head_id} value={String(h.head_id)}>
                    {h.head_name} · {h.facility_id} ({h.email_address})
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

                  {/* Active Zone Scope Strip */}
                  <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300">
                      <MapPin className="w-3 h-3 text-royalBlue dark:text-blue-400" />
                      Zone Scope:
                    </span>
                    {selectedZones.length === 0 ? (
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-nocCardElevated text-slate-700 dark:text-slate-200">
                        All Facility Zones ({FACILITY_TELEMETRY_ZONES.length})
                      </span>
                    ) : (
                      selectedZones.map((zoneName) => (
                        <span
                          key={zoneName}
                          className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-royalBlue dark:text-blue-300 border border-blue-200/70 dark:border-blue-800"
                        >
                          {zoneName}
                        </span>
                      ))
                    )}
                    {typeof preview.csvRowCount === 'number' && (
                      <span className="ml-auto font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {preview.csvRowCount.toLocaleString()} telemetry rows matched
                      </span>
                    )}
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                      Executive Summary
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                      {preview.executiveSummary}
                    </p>
                  </div>
                </div>

                {/* Telemetry Log CSV Preview (Highlighted when CSV selected or zone filter active) */}
                {preview.telemetryCsvPreview &&
                  preview.telemetryCsvPreview.rows.length > 0 &&
                  (isCsvMode || selectedZones.length > 0) && (
                    <div className="rounded-xl bg-white dark:bg-nocCard border border-emerald-200/80 dark:border-emerald-900/70 overflow-hidden">
                      <div className="px-3.5 py-2 border-b border-emerald-100 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/30 flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slateDark dark:text-white flex items-center gap-1.5">
                          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          CSV Telemetry Log Preview ({activeZoneSummary})
                        </span>
                        <span className="font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {preview.csvRowCount?.toLocaleString()} rows in file
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-[11px] tabular-nums">
                          <thead>
                            <tr className="bg-slate-50 dark:bg-nocCardElevated text-slate-500 dark:text-slate-400">
                              {[0, 1, 2, 3, 4, 6, 10].map((idx) => (
                                <th key={idx} className="py-1.5 px-2.5 font-semibold whitespace-nowrap">
                                  {preview.telemetryCsvPreview!.headers[idx]}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-[10px]">
                            {preview.telemetryCsvPreview.rows.slice(0, 5).map((row, rIdx) => (
                              <tr key={rIdx} className="text-slate-700 dark:text-slate-200">
                                <td className="py-1.5 px-2.5 whitespace-nowrap">{row[0]}</td>
                                <td className="py-1.5 px-2.5 whitespace-nowrap">{row[1]}</td>
                                <td className="py-1.5 px-2.5 font-sans font-semibold text-royalBlue dark:text-blue-300 whitespace-nowrap">
                                  {row[2]}
                                </td>
                                <td className="py-1.5 px-2.5 whitespace-nowrap">{row[3]}</td>
                                <td className="py-1.5 px-2.5 whitespace-nowrap">{row[4]}</td>
                                <td className="py-1.5 px-2.5 whitespace-nowrap">{row[6]}</td>
                                <td className="py-1.5 px-2.5 whitespace-nowrap">
                                  {row[10] === '1' ? 'Alert' : 'Normal'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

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

                {/* Preview Tables */}
                {preview.tables
                  .filter((t) => t.rows.length > 0)
                  .slice(0, isCsvMode ? 1 : 2)
                  .map((tbl) => (
                    <div
                      key={tbl.title}
                      className="rounded-xl bg-white dark:bg-nocCard border border-slate-200 dark:border-nocBorder overflow-hidden"
                    >
                      <div className="px-3.5 py-2 border-b border-slate-200 dark:border-nocBorder text-xs font-bold text-slateDark dark:text-white">
                        {tbl.title}
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-[11px]">
                          <thead>
                            <tr className="bg-slate-50 dark:bg-nocCardElevated text-slate-500 dark:text-slate-400">
                              {tbl.columns.map((c) => (
                                <th key={c} className="py-2 px-3 font-semibold whitespace-nowrap">
                                  {c}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {tbl.rows.slice(0, 4).map((r, rIdx) => (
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
                  ))}

                {/* Recommendations */}
                {!isCsvMode && (
                  <div className="rounded-xl bg-white dark:bg-nocCard border border-slate-200 dark:border-nocBorder p-3.5">
                    <div className="text-xs font-bold text-slateDark dark:text-white mb-2">
                      Recommended Actions
                    </div>
                    <ol className="space-y-2 text-[11px] text-slate-700 dark:text-slate-200">
                      {preview.recommendations.map((rec, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="font-mono text-[11px] font-bold text-royalBlue dark:text-blue-400 shrink-0 mt-0.5">
                            {i + 1}.
                          </span>
                          <span className="leading-relaxed">{rec}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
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
                <span>
                  Download {format.toUpperCase()}
                  {selectedZones.length > 0 ? ` (${selectedZones.length} Zone${selectedZones.length > 1 ? 's' : ''})` : ''}
                </span>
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
                <span>Email to {activeMeta.deptLabel}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
