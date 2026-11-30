import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import PDFDocument from 'pdfkit';
import type {
  CompiledReportData,
  DateRangePreset,
  DepartmentType,
  ReportType,
} from '../types/operations';
import { getFacilityAgentSnapshot } from './db.ts';
import {
  exportTelemetryCsv,
  getTelemetryCsvRows,
  normalizeTelemetryZones,
} from './energyEngine.ts';
import {
  getMaintenanceKpis,
  getPredictiveHealthForecast,
  listMaintenanceAssets,
  listWorkOrders,
} from './maintenanceEngine.ts';
import { getOccupancySecurityOverview } from './occupancySecurityEngine.ts';

export interface CompileReportInput {
  reportType: ReportType;
  facilityId: string;
  dateRange: DateRangePreset;
  customStart?: string;
  customEnd?: string;
  zones?: string[];
  liveOverrides?: {
    anomalyResolved?: boolean;
    hvacSetpoint?: number;
    electricityKwh?: number;
    peakKw?: number;
  };
}

interface CachedAiNarrative {
  executiveSummary: string;
  recommendations: string[];
  expiresAt: number;
}

const aiNarrativeCache = new Map<string, CachedAiNarrative>();

function getReportGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function compileReportDataWithAi(
  input: CompileReportInput
): Promise<CompiledReportData> {
  const baseReport = compileReportData(input);
  const ai = getReportGeminiClient();
  if (!ai) {
    return baseReport;
  }

  const cacheKey = [
    baseReport.reportType,
    baseReport.facilityId,
    baseReport.dateRange,
    input.customStart || '',
    input.customEnd || '',
    (baseReport.selectedZones || []).join(','),
    String(Boolean(input.liveOverrides?.anomalyResolved)),
    String(input.liveOverrides?.hvacSetpoint ?? 22.5),
  ].join('|');

  const cached = aiNarrativeCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      ...baseReport,
      executiveSummary: cached.executiveSummary,
      recommendations: cached.recommendations,
    };
  }

  const kpiText = baseReport.kpis.map((k) => `- ${k.label}: ${k.value} (${k.delta || ''})`).join('\n');
  const tableText = baseReport.tables
    .map(
      (t) =>
        `${t.title}:\n` +
        t.rows.map((r) => `  • ${r.join(' | ')}`).join('\n')
    )
    .join('\n\n');

  const isMaintReport = baseReport.reportType === 'PREDICTIVE_MAINTENANCE';
  const isOccSecReport = baseReport.reportType === 'SECURITY_OCCUPANCY';
  const prompt = isMaintReport
    ? `
Write a short Report Summary and 3 Suggested Next Steps for this predictive equipment maintenance report.

Scope: ${baseReport.facilityName} (${baseReport.facilityId})
Time Period: ${baseReport.periodLabel}

Key Metrics:
${kpiText}

Equipment Forecasts & Work Orders:
${tableText}
`.trim()
    : isOccSecReport
    ? `
Write a short Report Summary and 3 Suggested Next Steps for this building occupancy and security intelligence report.

Scope: ${baseReport.facilityName} (${baseReport.facilityId})
Time Period: ${baseReport.periodLabel}

Key Metrics:
${kpiText}

Zone Utilization & Security Alerts:
${tableText}
`.trim()
    : `
Write a short Report Summary and 3 Suggested Next Steps for this building energy report.

Building: ${baseReport.facilityName} (${baseReport.facilityId})
Time Period: ${baseReport.periodLabel}

Main Numbers:
${kpiText}

System Details & Alerts:
${tableText}
`.trim();

  // Use standard Gemini 4 Hydrogen for fast, clear report narratives with Flash Lite fallback
  const candidateModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];

  for (const model of candidateModels) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          ...(model === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
          systemInstruction: isMaintReport
            ? 'You write facility predictive maintenance reports in clear, simple, professional English for operations leaders. Explain technical readings plainly and cite exact figures from the prompt (health scores, vibration in mm/s, temperature in °C, remaining operating hours, work order numbers, and INR savings). Return strict JSON with executiveSummary (2 to 3 concise, polished sentences) and recommendations (array of 3 clear, prioritized preventative maintenance actions formatted as "Action — Expected benefit").'
            : isOccSecReport
            ? 'You write workplace occupancy and physical security reports in clear, simple, professional English for facility managers. Cite exact figures from the prompt (occupancy percentage, headcount vs. capacity, active visitors, forecast accuracy percentage, and security incidents). Return strict JSON with executiveSummary (2 to 3 concise, polished sentences) and recommendations (array of 3 practical actions formatted as "Action — Expected benefit").'
            : 'You write facility energy and sustainability reports in clear, simple, professional English for executives and site managers. Avoid dense jargon while keeping exact figures from the prompt (MWh, kW, %, °C, kg CO2). Return strict JSON with executiveSummary (2 to 3 concise, polished sentences summarizing energy use, HVAC vs. lighting split, efficiency score, and carbon reduction) and recommendations (array of 3 practical, high-impact actions formatted as "Action — Expected benefit").',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: {
                type: Type.STRING,
                description:
                  '2 to 3 concise, professional sentences in clear plain English summarizing key performance metrics and status.',
              },
              recommendations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  '3 concise, actionable next steps written in clear professional English.',
              },
            },
            required: ['executiveSummary', 'recommendations'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        executiveSummary?: string;
        recommendations?: string[];
      };

      const summary =
        typeof parsed.executiveSummary === 'string' && parsed.executiveSummary.trim()
          ? parsed.executiveSummary.trim()
          : baseReport.executiveSummary;
      const recs =
        Array.isArray(parsed.recommendations) && parsed.recommendations.length > 0
          ? parsed.recommendations
              .map((r) => String(r).trim())
              .filter(Boolean)
              .slice(0, 3)
          : baseReport.recommendations;

      aiNarrativeCache.set(cacheKey, {
        executiveSummary: summary,
        recommendations: recs,
        expiresAt: Date.now() + 60_000,
      });

      return {
        ...baseReport,
        executiveSummary: summary,
        recommendations: recs,
      };
    } catch {
      // Try next fallback model
    }
  }

  return baseReport;
}

export function getDepartmentForReportType(reportType: ReportType): DepartmentType {
  switch (reportType) {
    case 'ENERGY_SUSTAINABILITY':
      return 'ENERGY';
    case 'PREDICTIVE_MAINTENANCE':
      return 'MAINTENANCE';
    case 'SECURITY_OCCUPANCY':
      return 'SECURITY';
    case 'EXECUTIVE_COST_ROI':
      return 'EXECUTIVE_COST';
  }
}

function mapTextToTelemetryZone(text: string): string {
  const lower = text.toLowerCase();
  if (
    lower.includes('server') ||
    lower.includes('idf') ||
    lower.includes('ups') ||
    lower.includes('transformer') ||
    lower.includes('substation') ||
    lower.includes('generator')
  ) {
    return 'Server Room';
  }
  if (
    lower.includes('chiller') ||
    lower.includes('hvac') ||
    lower.includes('ahu') ||
    lower.includes('cooling tower') ||
    lower.includes('pump') ||
    lower.includes('vav') ||
    lower.includes('mechanical')
  ) {
    return 'HVAC Core';
  }
  if (
    lower.includes('cleanbench') ||
    lower.includes('cleanroom') ||
    lower.includes('fume') ||
    lower.includes('east lab') ||
    lower.includes('r&d') ||
    lower.includes('lab')
  ) {
    return 'East Cleanbench Lab';
  }
  if (
    lower.includes('dock') ||
    lower.includes('parking') ||
    lower.includes('fleet') ||
    lower.includes('gate') ||
    lower.includes('surface lot')
  ) {
    return 'Loading Dock & Parking';
  }
  if (
    lower.includes('floor 2') ||
    lower.includes('zone b') ||
    lower.includes('engineering') ||
    lower.includes('briefing') ||
    lower.includes('executive') ||
    lower.includes('floor 3')
  ) {
    return 'Floor 2 Engineering';
  }
  return 'Floor 1 Operations';
}

function withCsvTelemetryMetadata(
  report: CompiledReportData,
  input: CompileReportInput,
  selectedZones: string[]
): CompiledReportData {
  const csvPreview = getTelemetryCsvRows(report.facilityId, {
    zones: selectedZones,
    dateRange: input.dateRange,
    customStart: input.customStart,
    customEnd: input.customEnd,
    limit: 6,
  });

  const zoneBadge =
    selectedZones.length > 0 ? `Filtered Zones: ${selectedZones.join(', ')}` : '';
  const subtitle = zoneBadge ? `${report.subtitle} · ${zoneBadge}` : report.subtitle;

  return {
    ...report,
    subtitle,
    selectedZones,
    csvRowCount: csvPreview.totalRows,
    telemetryCsvPreview: {
      headers: csvPreview.headers,
      rows: csvPreview.rows,
    },
  };
}

export function compileReportData(input: CompileReportInput): CompiledReportData {
  const selectedZones = normalizeTelemetryZones(input.zones);
  const report = buildBaseCompiledReportData(input, selectedZones);
  return withCsvTelemetryMetadata(report, input, selectedZones);
}

function buildBaseCompiledReportData(
  input: CompileReportInput,
  selectedZones: string[]
): CompiledReportData {
  const snap = getFacilityAgentSnapshot(input.facilityId);
  const { facility, energy, maintenance, occupancy, security, cost, alerts } = snap;
  const generatedAt = new Date().toISOString();

  const matchesZone = (text: string) =>
    selectedZones.length === 0 || selectedZones.includes(mapTextToTelemetryZone(text));

  const periodFactor =
    input.dateRange === '24H'
      ? 1
      : input.dateRange === '7D'
      ? 6.8
      : input.dateRange === '30D'
      ? 28.4
      : 14;

  const periodLabel =
    input.dateRange === 'Custom' && input.customStart && input.customEnd
      ? `${input.customStart} to ${input.customEnd}`
      : input.dateRange === '24H'
      ? 'Last 24 Hours'
      : input.dateRange === '7D'
      ? 'Last 7 Days'
      : input.dateRange === '30D'
      ? 'Last 30 Days'
      : 'Custom Dates';

  const zoneClause =
    selectedZones.length > 0
      ? ` Scope is filtered to: ${selectedZones.join(', ')}.`
      : '';

  if (input.reportType === 'ENERGY_SUSTAINABILITY') {
    const baseMwh = Number(energy?.electricity_mwh ?? 1.28);
    const liveMwh = input.liveOverrides?.electricityKwh
      ? input.liveOverrides.electricityKwh / 1000
      : baseMwh;
    const totalMwh = (liveMwh * periodFactor).toFixed(2);
    const defaultPeak =
      facility.facility_id === 'FAC-001'
        ? input.liveOverrides?.anomalyResolved
          ? 382
          : 452
        : facility.facility_id === 'FAC-002'
        ? 318
        : 264;
    const peakKw = input.liveOverrides?.peakKw ?? defaultPeak;
    const hvacPct = input.liveOverrides?.anomalyResolved && facility.facility_id === 'FAC-001'
      ? Math.max(38, Number(energy?.hvac_pct ?? 45) - 3)
      : Number(energy?.hvac_pct ?? 45);
    const lightingPct = Number(energy?.lighting_pct ?? 28);
    const equipPct = Number(energy?.equipment_pct ?? 18);
    const otherPct = Math.max(0, 100 - hvacPct - lightingPct - equipPct);
    const effScore =
      Number(energy?.efficiency_score ?? 82) +
      (facility.facility_id === 'FAC-001' && input.liveOverrides?.anomalyResolved ? 5 : 0);
    const carbonPct =
      Number(energy?.carbon_reduction_pct ?? 15) +
      (facility.facility_id === 'FAC-001' && input.liveOverrides?.anomalyResolved ? 2 : 0);
    const carbonKg = Math.round(Number(energy?.carbon_avoided_kg ?? 620) * periodFactor);

    const recs =
      facility.facility_id === 'FAC-001'
        ? [
            'Reduce Chiller #2 cooling output by 12% between 2:00 PM and 4:00 PM to save approximately ₹3,450 per day during peak utility rates.',
            input.liveOverrides?.anomalyResolved
              ? 'Maintain the 12% cooling reduction on Zone B (VAV-B-04), which has successfully stabilized afternoon demand.'
              : 'Lower Zone B cooling (VAV-B-04) by 12% immediately to resolve the 2:30 PM demand spike.',
            'Keep automated daylight and corridor motion dimming enabled to trim unnecessary daytime lighting consumption.',
          ]
        : facility.facility_id === 'FAC-002'
        ? [
            'Schedule Building B chiller staging smoothly from 2:00 PM to 4:00 PM to prevent afternoon peak tariff surcharges.',
            'Raise cooling setpoints by 0.5°C in unoccupied annex zones after 6:00 PM to reduce evening baseload.',
            'Keep hallway occupancy dimming active to hold lighting consumption near 22% of total building load.',
          ]
        : [
            'Keep East Lab automated daylight dimming enabled to sustain a 16% reduction in daytime lighting demand.',
            'Automate power-off schedules for non-critical lab bench equipment after 7:00 PM.',
            'Monitor afternoon cooling demand around 2:00 PM to keep Building C total load below 270 kW.',
          ];

    return {
      reportType: input.reportType,
      title: 'Energy & Carbon Performance Report',
      subtitle: 'Electricity usage, building system breakdown, and recommended savings actions',
      targetDepartment: 'ENERGY',
      facilityId: facility.facility_id,
      facilityName: facility.name,
      facilityLocation: facility.location,
      dateRange: input.dateRange,
      periodLabel,
      generatedAt,
      executiveSummary: `During the ${periodLabel.toLowerCase()}, ${facility.name} consumed ${totalMwh} MWh of electricity with a peak demand of ${peakKw} kW. Heating and cooling accounted for ${hvacPct}% of total usage while lighting used ${lightingPct}%, earning an efficiency rating of ${effScore}/100 and avoiding ${carbonKg.toLocaleString()} kg of CO₂ (${carbonPct.toFixed(1)}% reduction).${zoneClause}`,
      kpis: [
        { label: 'Total Electricity Used', value: `${totalMwh} MWh`, delta: '8.2% below baseline', tone: 'blue' },
        {
          label: 'Peak Power Demand',
          value: `${peakKw} kW`,
          delta:
            facility.facility_id === 'FAC-001' && !input.liveOverrides?.anomalyResolved
              ? '2:30 PM spike detected'
              : 'Within normal operating range',
          tone: 'slate',
        },
        { label: 'HVAC vs. Lighting Split', value: `${hvacPct}% / ${lightingPct}%`, delta: 'Primary building loads', tone: 'amber' },
        { label: 'Efficiency & Carbon Saved', value: `${effScore}/100 · -${carbonPct}% CO₂`, delta: `${carbonKg.toLocaleString()} kg CO₂ avoided`, tone: 'emerald' },
      ],
      tables: [
        {
          title: 'Energy Consumption by Building System',
          columns: ['Building System', 'Load Share', 'Energy Used', 'Current Operating Mode'],
          rows: [
            ['Heating & Cooling (HVAC)', `${hvacPct}%`, `${Math.round(Number(totalMwh) * 1000 * (hvacPct / 100)).toLocaleString()} kWh`, `Target ${input.liveOverrides?.hvacSetpoint?.toFixed(1) ?? '22.5'}°C · High Efficiency`],
            ['Interior Lighting', `${lightingPct}%`, `${Math.round(Number(totalMwh) * 1000 * (lightingPct / 100)).toLocaleString()} kWh`, 'Automated Daylight Dimming Active'],
            ['IT & Equipment Plug Loads', `${equipPct}%`, `${Math.round(Number(totalMwh) * 1000 * (equipPct / 100)).toLocaleString()} kWh`, 'After-Hours Power Management'],
            ['Auxiliary & Standby Systems', `${otherPct}%`, `${Math.round(Number(totalMwh) * 1000 * (otherPct / 100)).toLocaleString()} kWh`, 'Normal Standby Baseline'],
          ],
        },
        {
          title: 'Active Energy Alerts',
          columns: ['Alert ID', 'Area / Unit', 'Priority', 'Details'],
          rows: alerts
            .filter(
              (a) =>
                String(a.department_type) === 'ENERGY' &&
                matchesZone(`${a.asset_or_zone} ${a.metric_summary}`)
            )
            .map((a) => [
              String(a.alert_id),
              String(a.asset_or_zone),
              String(a.severity),
              String(a.metric_summary),
            ]),
        },
      ],
      recommendations: recs,
    };
  }

  if (input.reportType === 'PREDICTIVE_MAINTENANCE') {
    const isAllScope = input.facilityId.toUpperCase() === 'ALL';
    const scopeFacilityId = isAllScope ? 'ALL' : facility.facility_id;
    const scopeName = isAllScope ? 'All Buildings (A, B & C Portfolio)' : facility.name;
    const scopeLocation = isAllScope ? 'Palo Alto Campus (FAC-001 – FAC-003)' : facility.location;

    const kpisLive = getMaintenanceKpis(scopeFacilityId);
    const assetsLive = listMaintenanceAssets(scopeFacilityId);
    const workOrdersLive = listWorkOrders(scopeFacilityId);
    const forecastLive = getPredictiveHealthForecast(scopeFacilityId);

    const dist = kpisLive.health_distribution;
    const activeWos = workOrdersLive.filter((w) => w.status !== 'Resolved');
    const topForecast = forecastLive.forecasts[0];
    const topTask = forecastLive.preventative_tasks[0];

    const summaryLead =
      topForecast && (forecastLive.high_risk_count > 0 || forecastLive.warning_count > 0)
        ? `Across ${kpisLive.assets_monitored} monitored machines in ${scopeName}, the overall Equipment Health Score is ${forecastLive.composite_score}/100 (${forecastLive.health_tier}), with ${forecastLive.high_risk_count} critical-risk and ${forecastLive.warning_count} warning units. The highest near-term risk is ${topForecast.asset_name} (${topForecast.failure_probability_7d}% 7-day failure risk, ~${topForecast.predicted_rul_hours} operating hours remaining due to ${topForecast.primary_risk_driver}). Completing the scheduled preventative actions improves the 7-day projected health score from ${forecastLive.projected_score_7d}/100 to ${forecastLive.projected_score_mitigated_7d}/100.${zoneClause}`
        : `All ${kpisLive.assets_monitored} monitored machines in ${scopeName} maintain an Equipment Health Score of ${forecastLive.composite_score}/100 (${forecastLive.health_tier}) across ${forecastLive.telemetry_readings_analyzed.toLocaleString()} sensor readings, with ${activeWos.length} open repair tickets.${zoneClause}`;

    const dynamicRecs =
      forecastLive.preventative_tasks.length > 0
        ? forecastLive.preventative_tasks
            .slice(0, 3)
            .map(
              (t) =>
                `[${t.priority}] ${t.asset_name}: ${t.title} — schedule within ${t.recommended_window} to avoid roughly ${t.downtime_avoided_hours} hours of unplanned downtime (est. ₹${t.estimated_cost_inr.toLocaleString('en-IN')}).`
            )
        : [
            `Continue routine vibration and temperature monitoring across ${scopeName}.`,
            topTask
              ? `${topTask.asset_name}: ${topTask.title}.`
              : 'Review quarterly lubrication and air-filter replacement schedules.',
            'Keep automated predictive alerts enabled for the Maintenance Manager.',
          ];

    return {
      reportType: input.reportType,
      title: 'Predictive Maintenance & Asset Health Report',
      subtitle: 'Equipment reliability scores, 7-day failure outlook, and scheduled work orders',
      targetDepartment: 'MAINTENANCE',
      facilityId: scopeFacilityId,
      facilityName: scopeName,
      facilityLocation: scopeLocation,
      dateRange: input.dateRange,
      periodLabel,
      generatedAt,
      executiveSummary: summaryLead,
      kpis: [
        {
          label: 'Equipment Health Score',
          value: `${forecastLive.composite_score} / 100`,
          delta: `7-day outlook: ${forecastLive.projected_score_7d} → ${forecastLive.projected_score_mitigated_7d} with maintenance`,
          tone: forecastLive.composite_score >= 75 ? 'emerald' : 'amber',
        },
        {
          label: 'Monitored Fleet Status',
          value: `${assetsLive.length} Units`,
          delta: `${dist.critical_count} Critical · ${dist.warning_count} Warning · ${dist.excellent_count + dist.good_count} Healthy`,
          tone: dist.critical_count > 0 ? 'rose' : 'blue',
        },
        {
          label: 'Open Work Orders',
          value: `${activeWos.length} Active`,
          delta: `${kpisLive.predicted_failures} units flagged within 7 days`,
          tone: 'amber',
        },
        {
          label: 'Avoided Downtime & Savings',
          value: `₹${kpisLive.estimated_monthly_savings_inr.toLocaleString('en-IN')}/mo`,
          delta: `${kpisLive.total_downtime_avoided_hours} hours of downtime prevented`,
          tone: 'emerald',
        },
      ],
      tables: [
        {
          title: 'Equipment Failure Outlook & Sensor Readings',
          columns: ['Asset ID', 'Equipment', 'Health Rating', 'Vibration / Temp', '7-Day Risk & Lead Time', 'Primary Risk Factor'],
          rows: forecastLive.forecasts
            .filter((f) => matchesZone(`${f.asset_name} ${f.location || ''} ${f.primary_risk_driver}`))
            .slice(0, 8)
            .map((f) => [
              f.asset_id,
              isAllScope ? `${f.asset_name} (${f.facility_id})` : f.asset_name,
              `${f.health_score}/100 (${f.health_tier})`,
              `${f.vibration_mm_s.toFixed(2)} mm/s · ${f.temp_c.toFixed(1)}°C`,
              `${f.failure_probability_7d}% · ${f.estimated_failure_window}`,
              f.primary_risk_driver,
            ]),
        },
        {
          title: 'Scheduled Work Orders',
          columns: ['Ticket ID', 'Equipment', 'Priority', 'Issue Summary', 'Target Date', 'Status'],
          rows: (workOrdersLive.length > 0 ? workOrdersLive : [])
            .filter((w) => matchesZone(`${w.asset_name} ${w.issue_type}`))
            .slice(0, 8)
            .map((w) => [
              w.work_order_no,
              isAllScope ? `${w.asset_name} (${w.facility_id})` : w.asset_name,
              w.severity,
              w.issue_type,
              w.maintenance_date,
              w.status,
            ]),
        },
      ],
      recommendations: dynamicRecs,
    };
  }

  if (input.reportType === 'SECURITY_OCCUPANCY') {
    const isAllScope = input.facilityId.toUpperCase() === 'ALL';
    const scopeFacilityId = isAllScope ? 'ALL' : facility.facility_id;
    const scopeName = isAllScope ? 'All Buildings (A, B & C Portfolio)' : facility.name;
    const scopeLocation = isAllScope ? 'Palo Alto Campus (FAC-001 – FAC-003)' : facility.location;
    const m3 = getOccupancySecurityOverview(scopeFacilityId);

    const openEvents = m3.security_events.filter((e) => e.status !== 'Resolved');

    return {
      reportType: input.reportType,
      title: 'Occupancy & Physical Security Report',
      subtitle: 'Workspace utilization, attendance forecast accuracy, and access incident log',
      targetDepartment: 'SECURITY',
      facilityId: scopeFacilityId,
      facilityName: scopeName,
      facilityLocation: scopeLocation,
      dateRange: input.dateRange,
      periodLabel,
      generatedAt,
      executiveSummary: `${scopeName} is currently operating at ${m3.kpis.occupancy_rate_pct}% occupancy (${m3.kpis.total_occupancy} of ${m3.kpis.total_capacity} seats) with ${m3.kpis.active_visitors} checked-in visitors and ${m3.benchmark.accuracy_pct}% 7-day occupancy forecast accuracy. Physical security monitoring recorded ${m3.kpis.security_events_count} events (${openEvents.length} open or under review, including ${m3.kpis.unauthorized_access_count} unauthorized access alerts).${zoneClause}`,
      kpis: [
        {
          label: 'Current Occupancy',
          value: `${m3.kpis.occupancy_rate_pct}% (${m3.kpis.total_occupancy}/${m3.kpis.total_capacity})`,
          delta: `${m3.kpis.overcrowded_zones_count} high-density zone(s)`,
          tone: m3.kpis.overcrowded_zones_count > 0 ? 'amber' : 'blue',
        },
        {
          label: 'Active Visitors',
          value: `${m3.kpis.active_visitors} Visitors`,
          delta: 'Verified reception & escort log',
          tone: 'emerald',
        },
        {
          label: 'Security & Access Alerts',
          value: `${openEvents.length} Open / ${m3.kpis.security_events_count} Total`,
          delta: `${m3.kpis.unauthorized_access_count} unauthorized attempts`,
          tone: m3.kpis.unauthorized_access_count > 0 ? 'rose' : 'slate',
        },
        {
          label: '7-Day Forecast Accuracy',
          value: `${m3.benchmark.accuracy_pct}%`,
          delta: `Target ≥80% · Avg error ±${m3.benchmark.mae_people} people`,
          tone: 'emerald',
        },
      ],
      tables: [
        {
          title: 'Space Utilization by Zone',
          columns: ['Zone', 'Area Type', 'Occupancy', 'Utilization', 'Status'],
          rows: m3.zones
            .filter((z) => matchesZone(`${z.zone_name} ${z.floor_label} ${z.hvac_sync_status}`))
            .slice(0, 8)
            .map((z) => [
              isAllScope ? `${z.zone_name} (${z.facility_id})` : z.zone_name,
              z.category,
              `${z.current_occupancy} / ${z.capacity}`,
              `${z.utilization_pct}%`,
              z.status,
            ]),
        },
        {
          title: 'Access Control & Security Incident Log',
          columns: ['Time', 'Location', 'Incident', 'Badge / Camera', 'Priority & Status'],
          rows: m3.security_events
            .filter((s) => matchesZone(`${s.zone_name} ${s.event_type} ${s.details}`))
            .slice(0, 8)
            .map((s) => [
              String(s.occurred_at),
              isAllScope ? `${s.zone_name} (${s.facility_id})` : s.zone_name,
              s.event_type,
              s.camera_or_badge,
              `${s.severity} · ${s.status}`,
            ]),
        },
      ],
      recommendations:
        m3.insights.length > 0
          ? m3.insights.slice(0, 3).map((ins) => `${ins.title} — ${ins.summary}`)
          : [
              'Review open badge denial and contractor pass alerts in the security incident queue.',
              'Enable energy-saving HVAC setbacks in zones operating below 50% capacity.',
              'Keep occupancy forecasting calibrated across rolling 7-day attendance patterns.',
            ],
    };
  }

  // EXECUTIVE_COST_ROI
  const monthlySavings = Number(cost?.monthly_savings_usd ?? 4704);
  const costReductionPct = Number(cost?.cost_reduction_pct ?? 12.4);
  const tariffAvoided = Number(cost?.peak_tariff_avoided_usd ?? 1890);
  const roiPct = Number(cost?.cross_agent_roi_pct ?? 340);

  return {
    reportType: input.reportType,
    title: 'Facility Financial & Cost Savings Report',
    subtitle: 'Overall building performance rating and monthly utility cost reductions',
    targetDepartment: 'EXECUTIVE_COST',
    facilityId: facility.facility_id,
    facilityName: facility.name,
    facilityLocation: facility.location,
    dateRange: input.dateRange,
    periodLabel,
    generatedAt,
    executiveSummary: `${facility.name} achieved an overall Building Health Score of ${facility.health_score}/100 and reduced utility expenses by ${costReductionPct.toFixed(1)}%, saving $${monthlySavings.toLocaleString()} per month. Peak-hour chiller scheduling alone avoided $${tariffAvoided.toLocaleString()} in high-tariff demand charges.${zoneClause}`,
    kpis: [
      { label: 'Building Health Score', value: `${facility.health_score} / 100`, delta: 'Strong operational rating', tone: 'emerald' },
      { label: 'Utility Cost Reduction', value: `${costReductionPct.toFixed(1)}%`, delta: 'Compared to baseline', tone: 'blue' },
      { label: 'Monthly Savings', value: `$${monthlySavings.toLocaleString()}`, delta: `$${(monthlySavings * 12).toLocaleString()} annualized`, tone: 'emerald' },
      { label: 'Operational ROI', value: `${roiPct}%`, delta: `$${tariffAvoided.toLocaleString()} peak charges avoided`, tone: 'amber' },
    ],
    tables: [
      {
        title: 'Monthly Cost Reduction Breakdown',
        columns: ['Savings Initiative', 'Department', 'Monthly Savings', 'Status'],
        rows: [
          ['Afternoon Peak Chiller Optimization', 'Energy Management', `$${tariffAvoided.toLocaleString()}`, 'Active (Chiller #2)'],
          ['Daylight & Occupancy Lighting Dimming', 'Smart Lighting', '$1,420', 'Active (Floors 1–3)'],
          ['Early Motor Wear Detection', 'Maintenance Team', '$980', 'Work Order #WO-1089 Issued'],
          ['After-Hours Equipment Shutdown', 'Building Automation', '$414', 'Active'],
        ],
      },
    ],
    recommendations: [
      String(
        cost?.ai_optimization_summary ??
          'Roll out the afternoon cooling schedule across North Campus Annex to capture additional peak savings.'
      ),
      'Approve Work Order #WO-1089 (Chiller #2 fan motor) promptly to protect $980/month in avoided repair costs.',
      'Rebalance the Zone B cooling valve (VAV-B-04) to lift the overall Building Health Score above 92/100.',
    ],
  };
}

export async function generatePdfBuffer(report: CompiledReportData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 44 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const contentW = doc.page.width - 88;

    // Header Banner
    doc.rect(0, 0, doc.page.width, 86).fill('#1E40AF');
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(17)
      .text(report.title, 44, 22, { width: contentW });
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor('#DBEAFE')
      .text(`${report.subtitle}  |  ${report.facilityId} · ${report.facilityName}`, 44, 50, {
        width: contentW,
      });

    const zoneScopeText =
      report.selectedZones && report.selectedZones.length > 0
        ? report.selectedZones.join(', ')
        : 'All Facility Zones';

    let y = 104;
    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(8.5)
      .text(
        `Facility: ${report.facilityName} (${report.facilityLocation})   •   Period: ${report.periodLabel}   •   Zones: ${zoneScopeText}   •   Generated: ${report.generatedAt.slice(0, 19).replace('T', ' ')} UTC`,
        44,
        y,
        { width: contentW }
      );

    y = doc.y + 14;
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('Executive Summary', 44, y);
    y += 16;
    doc
      .fillColor('#334155')
      .font('Helvetica')
      .fontSize(9.5)
      .text(report.executiveSummary, 44, y, { width: contentW, lineGap: 3.5 });

    y = doc.y + 18;

    // KPI Cards Grid (includes Label, Value, and Delta context)
    const colW = (contentW - 16) / 2;
    const cardH = 58;
    report.kpis.forEach((kpi, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = 44 + col * (colW + 16);
      const by = y + row * (cardH + 10);
      doc.roundedRect(bx, by, colW, cardH, 6).fillAndStroke('#F8FAFC', '#E2E8F0');
      doc
        .fillColor('#64748B')
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .text(kpi.label.toUpperCase(), bx + 10, by + 9, { width: colW - 20 });
      doc
        .fillColor('#0F172A')
        .font('Helvetica-Bold')
        .fontSize(11.5)
        .text(kpi.value, bx + 10, by + 22, { width: colW - 20 });
      if (kpi.delta) {
        doc
          .fillColor('#047857')
          .font('Helvetica')
          .fontSize(7.5)
          .text(kpi.delta, bx + 10, by + 39, { width: colW - 20, ellipsis: true });
      }
    });

    y += Math.ceil(report.kpis.length / 2) * (cardH + 10) + 10;

    // Tables with adaptive row height
    for (const tbl of report.tables) {
      if (y > doc.page.height - 140) {
        doc.addPage();
        y = 48;
      }
      doc
        .fillColor('#0F172A')
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(tbl.title, 44, y);
      y += 16;

      if (tbl.rows.length === 0) {
        doc
          .fillColor('#64748B')
          .font('Helvetica')
          .fontSize(8.5)
          .text('No records matched the selected zone filter for this period.', 44, y);
        y += 22;
        continue;
      }

      const cellW = contentW / tbl.columns.length;

      // Table Header
      doc.rect(44, y, contentW, 22).fill('#EFF6FF');
      tbl.columns.forEach((col, cIdx) => {
        doc
          .fillColor('#1E3A8A')
          .font('Helvetica-Bold')
          .fontSize(8)
          .text(col, 48 + cIdx * cellW, y + 7, { width: cellW - 8, ellipsis: true });
      });
      y += 22;

      // Table Rows with automatic wrapping height
      tbl.rows.forEach((rowVals, rIdx) => {
        doc.font('Helvetica').fontSize(8);
        const rowHeights = rowVals.map((val) =>
          doc.heightOfString(val || '—', { width: cellW - 10, lineGap: 1.5 })
        );
        const rowH = Math.max(22, Math.ceil(Math.max(...rowHeights) + 12));

        if (y + rowH > doc.page.height - 54) {
          doc.addPage();
          y = 48;
        }
        const bg = rIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
        doc.rect(44, y, contentW, rowH).fillAndStroke(bg, '#E2E8F0');
        rowVals.forEach((val, cIdx) => {
          doc
            .fillColor('#1E293B')
            .font('Helvetica')
            .fontSize(8)
            .text(val || '—', 49 + cIdx * cellW, y + 6, {
              width: cellW - 10,
              lineGap: 1.5,
            });
        });
        y += rowH;
      });
      y += 16;
    }

    // Recommendations
    if (y > doc.page.height - 130) {
      doc.addPage();
      y = 48;
    }
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('Recommended Actions', 44, y);
    y += 16;

    report.recommendations.forEach((rec, index) => {
      doc.font('Helvetica').fontSize(9.2);
      const itemH = doc.heightOfString(rec, { width: contentW - 22, lineGap: 2.5 });
      if (y + itemH + 10 > doc.page.height - 44) {
        doc.addPage();
        y = 48;
      }
      doc
        .fillColor('#1E40AF')
        .font('Helvetica-Bold')
        .fontSize(9.2)
        .text(`${index + 1}.`, 46, y);
      doc
        .fillColor('#334155')
        .font('Helvetica')
        .fontSize(9.2)
        .text(rec, 62, y, { width: contentW - 22, lineGap: 2.5 });
      y = doc.y + 7;
    });

    doc.end();
  });
}

export async function generateDocxBuffer(report: CompiledReportData): Promise<Buffer> {
  const zoneLabel =
    report.selectedZones && report.selectedZones.length > 0
      ? report.selectedZones.join(', ')
      : 'All Facility Zones';

  const children: (Paragraph | Table)[] = [
    new Paragraph({
      text: report.title,
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 100 },
    }),
    new Paragraph({
      children: [
        new TextRun({ text: `${report.subtitle}`, italics: true, color: '475569', size: 20 }),
      ],
      spacing: { after: 120 },
    }),
    new Paragraph({
      children: [
        new TextRun({ text: 'Facility: ', bold: true }),
        new TextRun(`${report.facilityName} (${report.facilityId}) — ${report.facilityLocation}   |   `),
        new TextRun({ text: 'Period: ', bold: true }),
        new TextRun(`${report.periodLabel}   |   `),
        new TextRun({ text: 'Zones: ', bold: true }),
        new TextRun(zoneLabel),
      ],
      spacing: { after: 200 },
    }),
    new Paragraph({
      text: 'Executive Summary',
      heading: HeadingLevel.HEADING_2,
      spacing: { after: 80 },
    }),
    new Paragraph({
      text: report.executiveSummary,
      spacing: { after: 200 },
    }),
    new Paragraph({
      text: 'Key Metrics',
      heading: HeadingLevel.HEADING_2,
      spacing: { after: 80 },
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: ['Metric', 'Current Value', 'Context'].map(
            (h) =>
              new TableCell({
                shading: { fill: 'EFF6FF', type: ShadingType.CLEAR },
                children: [
                  new Paragraph({
                    children: [new TextRun({ text: h, bold: true, size: 20 })],
                  }),
                ],
              })
          ),
        }),
        ...report.kpis.map(
          (k) =>
            new TableRow({
              children: [k.label, k.value, k.delta || '—'].map(
                (val) =>
                  new TableCell({
                    borders: {
                      bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
                    },
                    children: [new Paragraph({ text: val })],
                  })
              ),
            })
        ),
      ],
    }),
  ];

  for (const tbl of report.tables) {
    children.push(
      new Paragraph({
        text: tbl.title,
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 240, after: 80 },
      }),
      tbl.rows.length > 0
        ? new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: tbl.columns.map(
                  (col) =>
                    new TableCell({
                      shading: { fill: 'F1F5F9', type: ShadingType.CLEAR },
                      children: [
                        new Paragraph({
                          children: [new TextRun({ text: col, bold: true, size: 18 })],
                        }),
                      ],
                    })
                ),
              }),
              ...tbl.rows.map(
                (rowVals) =>
                  new TableRow({
                    children: rowVals.map(
                      (cellVal) =>
                        new TableCell({
                          children: [new Paragraph({ text: cellVal })],
                        })
                    ),
                  })
              ),
            ],
          })
        : new Paragraph({
            text: 'No records matched the selected zone filter for this period.',
            spacing: { after: 120 },
          })
    );
  }

  children.push(
    new Paragraph({
      text: 'Recommended Actions',
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 240, after: 80 },
    }),
    ...report.recommendations.map(
      (rec) =>
        new Paragraph({
          text: rec,
          bullet: { level: 0 },
          spacing: { after: 60 },
        })
    ),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { before: 240 },
      children: [
        new TextRun({
          text: `Facility Operations & Intelligence Report · ${report.generatedAt}`,
          size: 16,
          color: '64748B',
        }),
      ],
    })
  );

  const doc = new Document({
    sections: [{ children }],
  });

  return Packer.toBuffer(doc);
}

export function generateMarkdownText(report: CompiledReportData): string {
  const zoneLabel =
    report.selectedZones && report.selectedZones.length > 0
      ? report.selectedZones.join(', ')
      : 'All Facility Zones';
  const lines: string[] = [
    `# ${report.title}`,
    `_${report.subtitle}_`,
    '',
    `- **Facility:** ${report.facilityName} (\`${report.facilityId}\`) — ${report.facilityLocation}`,
    `- **Time Period:** ${report.periodLabel}`,
    `- **Zone Scope:** ${zoneLabel}`,
    `- **Department:** \`${report.targetDepartment}\``,
    `- **Generated On:** ${report.generatedAt}`,
    '',
    '## Executive Summary',
    report.executiveSummary,
    '',
    '## Key Metrics',
    '| Metric | Current Value | Context |',
    '| :--- | :--- | :--- |',
    ...report.kpis.map((k) => `| ${k.label} | **${k.value}** | ${k.delta || '—'} |`),
    '',
  ];

  for (const tbl of report.tables) {
    lines.push(`## ${tbl.title}`);
    if (tbl.rows.length === 0) {
      lines.push('_No records matched the selected zone filter for this period._');
      lines.push('');
      continue;
    }
    lines.push(`| ${tbl.columns.join(' | ')} |`);
    lines.push(`| ${tbl.columns.map(() => ':---').join(' | ')} |`);
    for (const r of tbl.rows) {
      lines.push(`| ${r.join(' | ')} |`);
    }
    lines.push('');
  }

  lines.push('## Recommended Actions');
  report.recommendations.forEach((rec, i) => {
    lines.push(`${i + 1}. ${rec}`);
  });
  lines.push('');

  return lines.join('\n');
}

export function generateCsvText(
  report: CompiledReportData,
  options?: { zones?: string[]; customStart?: string; customEnd?: string }
): string {
  const zones =
    options?.zones && options.zones.length > 0 ? options.zones : report.selectedZones;
  return exportTelemetryCsv(report.facilityId, {
    zones,
    dateRange: report.dateRange,
    customStart: options?.customStart,
    customEnd: options?.customEnd,
  });
}
