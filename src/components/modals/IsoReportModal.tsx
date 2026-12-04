import {
  Check,
  CircleDollarSign,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Layers,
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
import { formatBuildingName } from '../navigation/milestoneViews';
import {
  FACILITY_TELEMETRY_ZONES,
  type CompiledReportData,
  type DateRangePreset,
  type ReportDocumentFormat,
} from '../../types/operations';

type ModalReportType =
  | 'FACILITY_INTELLIGENCE'
  | 'EXECUTIVE_COST_ROI'
  | 'SECURITY_OCCUPANCY'
  | 'PREDICTIVE_MAINTENANCE'
  | 'ENERGY_SUSTAINABILITY';

const REPORT_TYPE_META: Record<
  ModalReportType,
  {
    id: ModalReportType;
    label: string;
    shortDesc: string;
    dept: 'ENERGY' | 'MAINTENANCE' | 'SECURITY' | 'EXECUTIVE_COST';
    deptLabel: string;
  }
> = {
  FACILITY_INTELLIGENCE: {
    id: 'FACILITY_INTELLIGENCE',
    label: 'Unified Facility Intelligence (M1–M4)',
    shortDesc: 'Cross-agent summary spanning energy, maintenance, security, and OPEX ROI',
    dept: 'EXECUTIVE_COST',
    deptLabel: 'Executive & Cost Leads',
  },
  EXECUTIVE_COST_ROI: {
    id: 'EXECUTIVE_COST_ROI',
    label: 'Executive Cost & Vendor ROI',
    shortDesc: 'Monthly OPEX budget compliance, AI savings realized, and vendor contract governance',
    dept: 'EXECUTIVE_COST',
    deptLabel: 'Executive & Cost Leads',
  },
  SECURITY_OCCUPANCY: {
    id: 'SECURITY_OCCUPANCY',
    label: 'Occupancy & Physical Security',
    shortDesc: 'Space usage, visitor activity, 7-day forecast, and R1–R10 security rules',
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
  { id: 'json', label: 'JSON Data', ext: '.json' },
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
    costBuildingId,
    facilities,
    departmentHeads,
    anomalyResolved,
    hvacSetpoint,
    showToast,
    requestEmailConfirmation,
    openDeptDirectory,
  } = useEnergyDashboard();

  const [reportType, setReportType] = useState<ModalReportType>(
    activeMilestone === 'M4'
      ? 'FACILITY_INTELLIGENCE'
      : activeMilestone === 'M3'
      ? 'SECURITY_OCCUPANCY'
      : activeMilestone === 'M2'
      ? 'PREDICTIVE_MAINTENANCE'
      : 'ENERGY_SUSTAINABILITY'
  );
  const [facilityId, setFacilityId] = useState<string>(
    activeMilestone === 'M4'
      ? costBuildingId
      : activeMilestone === 'M3'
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
        activeMilestone === 'M4'
          ? 'FACILITY_INTELLIGENCE'
          : activeMilestone === 'M3'
          ? 'SECURITY_OCCUPANCY'
          : activeMilestone === 'M2'
          ? 'PREDICTIVE_MAINTENANCE'
          : 'ENERGY_SUSTAINABILITY';
      setReportType(nextType);
      setFacilityId(
        activeMilestone === 'M4'
          ? costBuildingId
          : activeMilestone === 'M3'
          ? occupancyBuildingId
          : activeMilestone === 'M2'
          ? maintenanceBuildingId
          : activeBuildingId
      );
      setDateRange(activeMilestone === 'M4' ? '30D' : activeMilestone === 'M2' ? '7D' : '24H');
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
    costBuildingId,
  ]);

  const handleSelectReportType = (nextType: ModalReportType) => {
    setReportType(nextType);
    setSelectedHeadId('auto');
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-950/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Export Telemetry Logs and Facility Report"
    >
      <div className="fixed inset-0" onClick={() => setReportModalOpen(false)} />

      <div className="relative z-10 w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141923] shadow-elevated">
        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between sticky top-0 bg-white/95 dark:bg-[#141923]/95 backdrop-blur-xs z-20">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-[#2B4C7E] dark:text-[#7BA6E0] flex items-center justify-center">
              {isCsvMode ? (
                <FileSpreadsheet className="w-4 h-4" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
            </span>
            <div>
              <h2 className="font-display font-semibold text-base text-neutral-900 dark:text-neutral-100">
                {isCsvMode ? 'Export CSV Telemetry & Report' : 'Generate & Preview Facility Report'}
              </h2>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Select facility scope, date range, and zones to preview, download, or email your{' '}
                {format.toUpperCase()} file
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReportModalOpen(false)}
            aria-label="Close report window"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Controls (5 Cols) */}
          <div className="lg:col-span-5 space-y-4">
            {/* Report Type Selector */}
            <div>
              <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 mb-2">
                1. Report Type
              </div>
              <div className="space-y-2">
                {(
                  [
                    'FACILITY_INTELLIGENCE',
                    'EXECUTIVE_COST_ROI',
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
                      className={`w-full text-left p-2.5 rounded-lg border flex items-start gap-2.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-[#2B4C7E] bg-[#2B4C7E]/5 dark:bg-[#2B4C7E]/15'
                          : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1C2331]/40 hover:bg-neutral-50 dark:hover:bg-neutral-800/60'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
                          isSelected
                            ? 'bg-[#2B4C7E] text-white'
                            : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-300'
                        }`}
                      >
                        {rtKey === 'FACILITY_INTELLIGENCE' ? (
                          <Layers className="w-3.5 h-3.5" />
                        ) : rtKey === 'EXECUTIVE_COST_ROI' ? (
                          <CircleDollarSign className="w-3.5 h-3.5" />
                        ) : rtKey === 'SECURITY_OCCUPANCY' ? (
                          <ShieldCheck className="w-3.5 h-3.5" />
                        ) : rtKey === 'PREDICTIVE_MAINTENANCE' ? (
                          <Wrench className="w-3.5 h-3.5" />
                        ) : (
                          <Zap className="w-3.5 h-3.5" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                          {meta.label}
                        </div>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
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
                <label className="block text-xs font-semibold text-neutral-900 dark:text-neutral-100 mb-1.5">
                  2. Choose Building
                </label>
                <select
                  value={facilityId}
                  onChange={(e) => setFacilityId(e.target.value)}
                  className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#1C2331] px-3 py-2 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#2B4C7E]"
                >
                  <option value="ALL">All Buildings (Building A, B &amp; C)</option>
                  {buildingOptions.map((f) => (
                    <option key={f.facility_id} value={f.facility_id}>
                      {formatBuildingName(f.facility_id, 'full')}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 mb-1.5">
                  3. Time Period
                </div>
                <div className="grid grid-cols-4 gap-1 bg-neutral-100 dark:bg-neutral-900 p-0.5 rounded-lg border border-neutral-200 dark:border-neutral-800">
                  {DATE_RANGES.map((dr) => (
                    <button
                      key={dr.id}
                      type="button"
                      onClick={() => setDateRange(dr.id)}
                      className={
                        dateRange === dr.id
                          ? 'py-1.5 px-2 rounded-md text-xs font-semibold bg-white dark:bg-[#1C2331] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700 cursor-pointer'
                          : 'py-1.5 px-2 rounded-md text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white cursor-pointer'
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
                      className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#1C2331] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100"
                    />
                    <input
                      type="date"
                      value={customEnd}
                      onChange={(e) => setCustomEnd(e.target.value)}
                      className="rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#1C2331] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* File Format */}
            <div>
              <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 mb-1.5">
                4. File Type
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {FORMAT_OPTIONS.map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setFormat(fmt.id)}
                    className={
                      format === fmt.id
                        ? 'py-2 px-2 rounded-lg border border-[#2B4C7E] bg-[#2B4C7E]/10 text-[#2B4C7E] dark:text-[#7BA6E0] text-xs font-semibold cursor-pointer whitespace-nowrap'
                        : 'py-2 px-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#1C2331] text-neutral-600 dark:text-neutral-300 text-xs font-medium cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-800 whitespace-nowrap'
                    }
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Telemetry Zone Filter */}
            <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                  <Filter className="w-3.5 h-3.5 text-[#2B4C7E] dark:text-[#7BA6E0]" />
                  <span>5. Filter Telemetry Logs by Zone</span>
                </div>
                <span className="font-mono text-[10px] font-medium px-2 py-0.5 rounded bg-white dark:bg-[#141923] border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300">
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
                      ? 'px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#2B4C7E] text-white cursor-pointer'
                      : 'px-2.5 py-1 rounded-md text-[11px] font-medium bg-white dark:bg-[#141923] border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer'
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
                      ? 'px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#2B4C7E] text-white cursor-pointer'
                      : 'px-2.5 py-1 rounded-md text-[11px] font-medium bg-white dark:bg-[#141923] border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer'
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
                          ? 'border-[#2B4C7E] bg-[#2B4C7E]/5 dark:bg-[#2B4C7E]/15'
                          : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800/80'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 mt-0.5 border ${
                          isChecked
                            ? 'bg-[#2B4C7E] border-[#2B4C7E] text-white'
                            : 'border-neutral-300 dark:border-neutral-600 bg-white dark:bg-[#1C2331]'
                        }`}
                      >
                        {isChecked && <Check className="w-3 h-3" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[11px] font-semibold text-neutral-900 dark:text-neutral-100 leading-tight">
                          {zone.label}
                        </span>
                        <span className="block text-[10px] text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                          {zone.subsystem}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Email Recipient */}
            <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#2B4C7E] dark:text-[#7BA6E0]" />
                  Send Email To
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setReportModalOpen(false);
                    openDeptDirectory('directory');
                  }}
                  className="text-[11px] font-semibold text-[#2B4C7E] dark:text-[#7BA6E0] hover:underline cursor-pointer whitespace-nowrap"
                >
                  + Manage Manager Mails
                </button>
              </div>
              <select
                value={selectedHeadId}
                onChange={(e) => setSelectedHeadId(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] px-2.5 py-1.5 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:border-[#2B4C7E]"
              >
                <option value="auto">
                  {matchedHead
                    ? `Auto: ${matchedHead.head_name} (${matchedHead.email_address})`
                    : `Auto: ${activeMeta.deptLabel}`}
                </option>
                {deptHeads.map((h) => (
                  <option key={h.head_id} value={String(h.head_id)}>
                    {h.head_name} · {formatBuildingName(h.facility_id)} ({h.email_address})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Right Live Report Preview (7 Cols) */}
          <div className="lg:col-span-7 flex flex-col justify-between rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#0D1117] p-5">
            {loadingPreview && !preview ? (
              <div className="flex-1 flex items-center justify-center py-20 text-xs text-neutral-500">
                <Loader2 className="w-4 h-4 animate-spin mr-2 text-[#2B4C7E] dark:text-[#7BA6E0]" />
                Building your report preview...
              </div>
            ) : preview ? (
              <div className="space-y-4">
                {/* Preview Banner */}
                <div className="rounded-lg bg-white dark:bg-[#141923] border border-neutral-200 dark:border-neutral-800 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-[10px] font-semibold text-[#2B4C7E] dark:text-[#7BA6E0] uppercase">
                        {preview.facilityId} · {preview.facilityName} · {preview.periodLabel}
                      </div>
                      <h3 className="font-display font-semibold text-base text-neutral-900 dark:text-neutral-100 mt-0.5">
                        {preview.title}
                      </h3>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                        {preview.subtitle}
                      </p>
                    </div>
                    <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900 shrink-0">
                      {format.toUpperCase()} READY
                    </span>
                  </div>

                  {/* Active Zone Scope Strip */}
                  <div className="mt-2.5 pt-2.5 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-semibold text-neutral-600 dark:text-neutral-300">
                      <MapPin className="w-3 h-3 text-[#2B4C7E] dark:text-[#7BA6E0]" />
                      Zone Scope:
                    </span>
                    {selectedZones.length === 0 ? (
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200">
                        All Facility Zones ({FACILITY_TELEMETRY_ZONES.length})
                      </span>
                    ) : (
                      selectedZones.map((zoneName) => (
                        <span
                          key={zoneName}
                          className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-[#2B4C7E]/10 text-[#2B4C7E] dark:text-[#7BA6E0] border border-[#2B4C7E]/30"
                        >
                          {zoneName}
                        </span>
                      ))
                    )}
                    {typeof preview.csvRowCount === 'number' && (
                      <span className="ml-auto font-mono text-[10px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                        {preview.csvRowCount.toLocaleString()} telemetry rows matched
                      </span>
                    )}
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-neutral-100 dark:border-neutral-800">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400 mb-1">
                      Executive Summary
                    </div>
                    <p className="text-xs text-neutral-700 dark:text-neutral-200 leading-relaxed">
                      {preview.executiveSummary}
                    </p>
                  </div>
                </div>

                {/* Telemetry Log CSV Preview (Highlighted when CSV selected or zone filter active) */}
                {preview.telemetryCsvPreview &&
                  preview.telemetryCsvPreview.rows.length > 0 &&
                  (isCsvMode || selectedZones.length > 0) && (
                    <div className="rounded-lg bg-white dark:bg-[#141923] border border-neutral-200 dark:border-neutral-800 overflow-hidden">
                      <div className="px-3.5 py-2 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-1.5">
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
                            <tr className="bg-neutral-50 dark:bg-neutral-900 text-neutral-500 dark:text-neutral-400 border-b border-neutral-200 dark:border-neutral-800">
                              {[0, 1, 2, 3, 4, 6, 10].map((idx) => (
                                <th key={idx} className="py-1.5 px-2.5 font-semibold whitespace-nowrap">
                                  {preview.telemetryCsvPreview!.headers[idx]}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800 font-mono text-[10px]">
                            {preview.telemetryCsvPreview.rows.slice(0, 5).map((row, rIdx) => (
                              <tr key={rIdx} className="text-neutral-700 dark:text-neutral-200">
                                <td className="py-1.5 px-2.5 whitespace-nowrap">{row[0]}</td>
                                <td className="py-1.5 px-2.5 whitespace-nowrap">{row[1]}</td>
                                <td className="py-1.5 px-2.5 font-sans font-semibold text-[#2B4C7E] dark:text-[#7BA6E0] whitespace-nowrap">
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
                      className="rounded-lg bg-white dark:bg-[#141923] border border-neutral-200 dark:border-neutral-800 p-3"
                    >
                      <div className="text-[10px] font-semibold text-neutral-500 dark:text-neutral-400 uppercase">
                        {k.label}
                      </div>
                      <div className="font-mono font-bold text-sm text-neutral-900 dark:text-neutral-100 mt-0.5 tabular-nums">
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
                  .slice(0, isCsvMode ? 1 : 3)
                  .map((tbl) => (
                    <div
                      key={tbl.title}
                      className="rounded-lg bg-white dark:bg-[#141923] border border-neutral-200 dark:border-neutral-800 overflow-hidden"
                    >
                      <div className="px-3.5 py-2 border-b border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-900 dark:text-neutral-100 flex items-center justify-between">
                        <span>{tbl.title}</span>
                        <span className="font-mono text-[10px] font-medium text-neutral-400">
                          {tbl.rows.length} row{tbl.rows.length === 1 ? '' : 's'}
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-[11px]">
                          <thead>
                            <tr className="bg-neutral-50 dark:bg-neutral-900 text-neutral-500 dark:text-neutral-400 border-b border-neutral-200 dark:border-neutral-800">
                              {tbl.columns.map((c) => (
                                <th key={c} className="py-2 px-3 font-semibold whitespace-nowrap">
                                  {c}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                            {tbl.rows.slice(0, 6).map((r, rIdx) => (
                              <tr key={rIdx} className="text-neutral-700 dark:text-neutral-200">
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
                  <div className="rounded-lg bg-white dark:bg-[#141923] border border-neutral-200 dark:border-neutral-800 p-3.5">
                    <div className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 mb-2">
                      Recommended Actions
                    </div>
                    <ol className="space-y-2 text-[11px] text-neutral-700 dark:text-neutral-200">
                      {preview.recommendations.map((rec, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="font-mono text-[11px] font-semibold text-[#2B4C7E] dark:text-[#7BA6E0] shrink-0 mt-0.5">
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
            <div className="mt-5 pt-4 border-t border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                disabled={downloading}
                onClick={() => void handleDownload()}
                className="flex-1 inline-flex items-center justify-center gap-2 border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#141923] hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-900 dark:text-neutral-100 text-xs font-semibold py-2.5 px-4 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {downloading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4 text-[#2B4C7E] dark:text-[#7BA6E0]" />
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
                className="flex-1 inline-flex items-center justify-center gap-2 bg-[#2B4C7E] hover:bg-[#223D66] text-white text-xs font-semibold py-2.5 px-4 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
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
