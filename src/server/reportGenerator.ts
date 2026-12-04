import crypto from 'crypto';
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
  ReportDocumentFormat,
  ReportType,
} from '../types/operations';
import {
  getCostExecutiveOverview,
  getExecutiveAnalytics,
  getRoiReport,
  normalizeM4FacilityScope,
} from './costExecutiveEngine.ts';
import { db, getFacility, getFacilityAgentSnapshot, listFacilities } from './db.ts';
import {
  detectEnergyAnomalies,
  exportTelemetryCsv,
  getPortfolioBenchmark,
  getSummaryKpis,
  getTelemetryCsvRows,
  normalizeTelemetryZones,
} from './energyEngine.ts';
import {
  getMaintenanceKpis,
  getPredictiveHealthForecast,
  listMaintenanceAssets,
  listWorkOrders,
} from './maintenanceEngine.ts';
import type { M4ReportHistoryRecord } from './m4Types.ts';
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

function ensureReportHistoryTable(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS M4_REPORT_HISTORY (
      report_id TEXT PRIMARY KEY,
      report_type TEXT NOT NULL,
      facility_id TEXT NOT NULL,
      date_range TEXT NOT NULL,
      format TEXT NOT NULL,
      title TEXT NOT NULL,
      executive_summary TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
}

function getReportGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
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
    'v2',
    baseReport.reportType,
    baseReport.facilityId,
    baseReport.dateRange,
    input.customStart || '',
    input.customEnd || '',
    (baseReport.selectedZones || []).join(','),
    String(Boolean(input.liveOverrides?.anomalyResolved)),
    String(input.liveOverrides?.hvacSetpoint ?? 22.5),
    baseReport.kpis.map((k) => k.value).join(','),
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
  const isCostRoiReport = baseReport.reportType === 'EXECUTIVE_COST_ROI';
  const isFacilityIntelReport = baseReport.reportType === 'FACILITY_INTELLIGENCE';
  const prompt = isFacilityIntelReport
    ? `
Write a short, easy-to-read Executive Summary and 3 Cross-Agent Recommended Actions for this unified M1-M4 Facility Intelligence Report.

Scope: ${baseReport.facilityName} (${baseReport.facilityId})
Time Period: ${baseReport.periodLabel}

Cross-Agent Key Metrics:
${kpiText}

Portfolio Matrix, Benchmarks & Correlations:
${tableText}
`.trim()
    : isCostRoiReport
    ? `
Write a short, easy-to-read Executive Summary and 3 Cost Optimization & Vendor Recommendations for this OPEX & ROI report.

Scope: ${baseReport.facilityName} (${baseReport.facilityId})
Time Period: ${baseReport.periodLabel}

Financial & ROI Metrics:
${kpiText}

OPEX Ledger, Cost Initiatives & Vendor Contracts:
${tableText}
`.trim()
    : isMaintReport
    ? `
Write a short, easy-to-read Report Summary and 3 Suggested Next Steps for this equipment maintenance report.

Scope: ${baseReport.facilityName} (${baseReport.facilityId})
Time Period: ${baseReport.periodLabel}

Key Metrics:
${kpiText}

Equipment Forecasts & Work Orders:
${tableText}
`.trim()
    : isOccSecReport
    ? `
Write a short, easy-to-read Report Summary and 3 Suggested Next Steps for this occupancy and physical security report.

Scope: ${baseReport.facilityName} (${baseReport.facilityId})
Time Period: ${baseReport.periodLabel}

Key Metrics:
${kpiText}

Zone Usage, Security Rules (R1-R10) & Incident Details:
${tableText}
`.trim()
    : `
Write a short, easy-to-read Report Summary and 3 Suggested Next Steps for this building energy report.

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
          systemInstruction: isFacilityIntelReport
            ? 'You write unified Facility Intelligence Reports in clear, simple, professional English synthesizing Energy (M1), Predictive Maintenance (M2), Occupancy & Security (M3), and Cost/Vendor Optimization (M4). Cite exact composite health scores, efficiency %, asset health scores, occupancy %, USD savings, ROI %, and vendor reclaimable amounts from the prompt. Return strict JSON with executiveSummary (2 to 3 concise sentences) and recommendations (array of 3 cross-agent actions formatted as "Action — Expected benefit").'
            : isCostRoiReport
            ? 'You write Executive Cost Optimization & ROI reports in clear, simple, professional English for finance and operations leaders. Cite exact USD budgets, actual spend, projected EOM variance %, monthly/annualized savings, peak tariff avoided, vendor contract utilization %, reclaimable USD, and cross-agent ROI % from the prompt. Return strict JSON with executiveSummary (2 to 3 clear sentences) and recommendations (array of 3 prioritized cost/vendor actions formatted as "Action — Expected USD savings & payback").'
            : isMaintReport
            ? 'You write facility maintenance reports in clear, simple, professional English that any manager can read quickly. Avoid stiff technical jargon, use short sentences, and cite exact numbers from the prompt (health scores, vibration in mm/s, temperature in °C, remaining operating hours, work order numbers, and INR savings). Return strict JSON with executiveSummary (2 to 3 clear sentences) and recommendations (array of 3 practical next steps formatted as "Action — Expected result").'
            : isOccSecReport
            ? 'You write building occupancy and security reports in clear, simple, professional English that any site leader can skim quickly. Use short, direct sentences, explain any security rule triggers (such as R8 tailgating, R9 visitor overstay, or R10 expired/revoked badges) in plain words, and cite exact numbers from the prompt (occupancy %, headcount vs. capacity, visitors on site, forecast accuracy %, and open alerts). Return strict JSON with executiveSummary (2 to 3 clear sentences) and recommendations (array of 3 practical next steps formatted as "Action — Expected result").'
            : 'You write building energy reports in clear, simple, professional English for executives and site managers. Use short, direct sentences with no technical jargon while keeping exact figures from the prompt (MWh, kW, %, °C, kg CO2). Return strict JSON with executiveSummary (2 to 3 clear sentences covering total electricity use, main load drivers, efficiency rating, and carbon savings) and recommendations (array of 3 practical next steps formatted as "Action — Expected result").',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: {
                type: Type.STRING,
                description:
                  '2 to 3 concise, professional sentences in clear, simple English summarizing key numbers and status.',
              },
              recommendations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  '3 concise, actionable next steps written in clear, simple business English.',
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
    case 'FACILITY_INTELLIGENCE':
      return 'EXECUTIVE_COST';
    default:
      throw new Error(`Unsupported reportType '${String(reportType)}'`);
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

function resolveScopeMetadata(facilityId: string): {
  scopeFacilityId: string;
  isAllScope: boolean;
  scopeName: string;
  scopeLocation: string;
} {
  const normalized = normalizeM4FacilityScope(facilityId);
  const isAllScope = normalized === 'ALL';
  if (isAllScope) {
    return {
      scopeFacilityId: 'ALL',
      isAllScope: true,
      scopeName: 'All Buildings (A, B & C Portfolio)',
      scopeLocation: 'Palo Alto Campus (FAC-001 – FAC-003)',
    };
  }
  const facRecord =
    getFacility(normalized) || listFacilities().find((f) => f.facility_id === normalized);
  return {
    scopeFacilityId: normalized,
    isAllScope: false,
    scopeName: facRecord?.name || normalized,
    scopeLocation: facRecord?.location || 'Palo Alto, CA',
  };
}

function buildBaseCompiledReportData(
  input: CompileReportInput,
  selectedZones: string[]
): CompiledReportData {
  const { scopeFacilityId, isAllScope, scopeName, scopeLocation } = resolveScopeMetadata(
    input.facilityId
  );
  const snap = getFacilityAgentSnapshot(isAllScope ? 'FAC-001' : scopeFacilityId);
  const { facility, energy, alerts } = snap;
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
    if (isAllScope) {
      const bm = getPortfolioBenchmark();
      const facIds = ['FAC-001', 'FAC-002', 'FAC-003'];
      const kpiList = facIds.map((id) =>
        getSummaryKpis(
          id,
          input.dateRange === '30D' ? 30 : input.dateRange === '24H' ? 1 : 7
        )
      );
      const totalKwh = kpiList.reduce((s, k) => s + k.total_energy_kwh, 0);
      const totalMwh = (totalKwh / 1000).toFixed(2);
      const totalPeakKw = bm.buildings.reduce((s, b) => s + b.peak_kw, 0);
      const avgHvacPct = Math.round(
        bm.buildings.reduce((s, b) => s + b.hvac_pct, 0) / Math.max(1, bm.buildings.length)
      );
      const avgLightPct = Math.round(
        bm.buildings.reduce((s, b) => s + b.lighting_pct, 0) / Math.max(1, bm.buildings.length)
      );
      const avgEquipPct = Math.round(
        bm.buildings.reduce((s, b) => s + b.equipment_pct, 0) / Math.max(1, bm.buildings.length)
      );
      const avgOtherPct = Math.max(0, 100 - avgHvacPct - avgLightPct - avgEquipPct);
      const avgEff = Math.round(
        kpiList.reduce((s, k) => s + k.efficiency_score_pct, 0) / Math.max(1, kpiList.length)
      );
      const avgCarbonPct = Number(
        (
          kpiList.reduce((s, k) => s + k.carbon_reduction_pct, 0) /
          Math.max(1, kpiList.length)
        ).toFixed(1)
      );
      const totalCarbonKg = Math.round(kpiList.reduce((s, k) => s + k.total_carbon_kg, 0));

      return {
        reportType: input.reportType,
        title: 'Energy & Carbon Performance Report',
        subtitle:
          'Portfolio electricity usage, building system breakdown, and recommended savings actions',
        targetDepartment: 'ENERGY',
        facilityId: 'ALL',
        facilityName: scopeName,
        facilityLocation: scopeLocation,
        dateRange: input.dateRange,
        periodLabel,
        generatedAt,
        executiveSummary: `During the ${periodLabel.toLowerCase()}, the portfolio used ${totalMwh} MWh of electricity across Buildings A, B, and C with a combined peak demand of ${totalPeakKw} kW. Heating and cooling averaged ${avgHvacPct}% of usage and lighting averaged ${avgLightPct}%, achieving a ${avgEff}/100 efficiency score and ${avgCarbonPct}% carbon reduction (${totalCarbonKg.toLocaleString()} kg CO₂ tracked).${zoneClause}`,
        kpis: [
          {
            label: 'Total Electricity Used',
            value: `${totalMwh} MWh`,
            delta: `${totalKwh.toLocaleString()} kWh portfolio`,
            tone: 'blue',
          },
          {
            label: 'Combined Peak Demand',
            value: `${totalPeakKw} kW`,
            delta: 'Across FAC-001 – FAC-003',
            tone: 'slate',
          },
          {
            label: 'HVAC vs. Lighting Split',
            value: `${avgHvacPct}% / ${avgLightPct}%`,
            delta: 'Portfolio average share',
            tone: 'amber',
          },
          {
            label: 'Efficiency & Carbon Saved',
            value: `${avgEff}/100 · -${avgCarbonPct}% CO₂`,
            delta: `${totalCarbonKg.toLocaleString()} kg CO₂ footprint`,
            tone: 'emerald',
          },
        ],
        tables: [
          {
            title: 'Building Energy Benchmark Breakdown',
            columns: ['Building', 'Peak kW', 'Daily kWh', 'HVAC / Light', 'Efficiency Score'],
            rows: bm.buildings.map((b) => [
              b.label,
              `${b.peak_kw} kW`,
              `${b.daily_kwh.toLocaleString()} kWh`,
              `${b.hvac_pct}% / ${b.lighting_pct}%`,
              `${b.efficiency_score}/100`,
            ]),
          },
          {
            title: 'Portfolio System Consumption Estimate',
            columns: ['Building System', 'Avg Share', 'Est. Energy', 'Operating Mode'],
            rows: [
              [
                'Heating & Cooling (HVAC)',
                `${avgHvacPct}%`,
                `${Math.round(totalKwh * (avgHvacPct / 100)).toLocaleString()} kWh`,
                'Automated TOU Chiller Staging',
              ],
              [
                'Interior Lighting',
                `${avgLightPct}%`,
                `${Math.round(totalKwh * (avgLightPct / 100)).toLocaleString()} kWh`,
                'Daylight & Motion Dimming',
              ],
              [
                'IT & Equipment Plug Loads',
                `${avgEquipPct}%`,
                `${Math.round(totalKwh * (avgEquipPct / 100)).toLocaleString()} kWh`,
                'After-Hours Standby Control',
              ],
              [
                'Auxiliary & Standby',
                `${avgOtherPct}%`,
                `${Math.round(totalKwh * (avgOtherPct / 100)).toLocaleString()} kWh`,
                'Baseline Monitoring',
              ],
            ],
          },
        ],
        recommendations: [
          'Shift Chiller #2 peak cooling load in Building A (2 PM–5 PM) to capture maximum demand-charge savings.',
          'Coordinate Building B and Building C VAV setbacks with M3 low-occupancy periods after 6 PM.',
          'Keep automated daylight harvesting active across East Lab and Main Office perimeter zones.',
        ],
      };
    }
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
    const flaggedVisitorsCount = m3.visitors.filter((v) => v.status === 'Flagged').length;
    const triggeredRules = m3.security_rules.filter((r) => r.status === 'Triggered');
    const orderedRules = [
      ...triggeredRules,
      ...m3.security_rules.filter((r) => r.status !== 'Triggered'),
    ];

    const topTriggeredText =
      triggeredRules.length > 0
        ? ` Active rule triggers include ${triggeredRules
            .slice(0, 4)
            .map((r) => `${r.rule_code} (${r.rule_name})`)
            .join(', ')}.`
        : ' All 10 monitored security rules (R1–R10) are currently clear.';

    const plainRecs: string[] = [];
    const crowdedZone = m3.zones.find(
      (z) => z.status === 'Overcrowded' || z.utilization_pct >= 90
    );
    const quietZone = m3.zones.find(
      (z) => z.category !== 'Parking Areas' && z.utilization_pct < 50
    );
    const expiredRule = triggeredRules.find((r) => r.rule_code === 'R10');
    const tailgateRule = triggeredRules.find((r) => r.rule_code === 'R8');
    const overstayRule = triggeredRules.find((r) => r.rule_code === 'R9');
    const restrictedRule = triggeredRules.find((r) => r.rule_code === 'R3' || r.rule_code === 'R4');

    if (expiredRule) {
      plainRecs.push(
        `Deactivate and replace flagged credentials (${expiredRule.rule_code}: ${expiredRule.rule_name}) — prevents unauthorized entry through turnstiles and restricted doors.`
      );
    }
    if (tailgateRule) {
      plainRecs.push(
        `Review door camera footage for tailgating near ${tailgateRule.last_zone || 'flagged entry doors'} (${tailgateRule.rule_code}) — ensures only one badged person enters per swipe.`
      );
    }
    if (overstayRule) {
      plainRecs.push(
        `Follow up with visitor hosts on overdue or unescorted guest passes (${overstayRule.rule_code}) — keeps reception records accurate and restricted zones protected.`
      );
    }
    if (restrictedRule && plainRecs.length < 3) {
      plainRecs.push(
        `Verify access logs for ${restrictedRule.last_zone || 'critical rooms'} (${restrictedRule.rule_code}: ${restrictedRule.rule_name}) — resolves high-priority perimeter and server room alerts.`
      );
    }
    if (crowdedZone && plainRecs.length < 3) {
      plainRecs.push(
        `Shift overflow seating away from ${crowdedZone.zone_name} (${crowdedZone.utilization_pct}% full) — keeps workspace comfort and safety within target limits.`
      );
    }
    if (quietZone && plainRecs.length < 3) {
      plainRecs.push(
        `Switch lighting and airflow to energy-saving mode in ${quietZone.zone_name} (${quietZone.utilization_pct}% full) — lowers utility costs in low-use areas.`
      );
    }
    while (plainRecs.length < 3) {
      const fallbacks = [
        'Close open badge and door alerts in the Security Workflow queue — keeps daily incident tracking up to date.',
        'Confirm visitor sign-out times at reception before end of business — ensures accurate headcounts in an emergency.',
        'Keep 7-day occupancy forecasts aligned with badge check-ins — helps plan space and HVAC schedules ahead of peak hours.',
      ];
      plainRecs.push(fallbacks[plainRecs.length]);
    }

    return {
      reportType: input.reportType,
      title: 'Occupancy & Physical Security Report',
      subtitle:
        'Clear overview of space usage, visitor activity, 7-day forecast accuracy, and security rules (R1–R10)',
      targetDepartment: 'SECURITY',
      facilityId: scopeFacilityId,
      facilityName: scopeName,
      facilityLocation: scopeLocation,
      dateRange: input.dateRange,
      periodLabel,
      generatedAt,
      executiveSummary: `During the ${periodLabel.toLowerCase()}, ${scopeName} operated at ${m3.kpis.occupancy_rate_pct}% occupancy (${m3.kpis.total_occupancy} of ${m3.kpis.total_capacity} seats used), with ${m3.kpis.active_visitors} visitors on site and ${m3.benchmark.accuracy_pct}% attendance forecast accuracy. Security checks recorded ${m3.kpis.security_events_count} events (${openEvents.length} still open) and triggered ${triggeredRules.length} of 10 security rules (R1–R10).${topTriggeredText}${zoneClause}`,
      kpis: [
        {
          label: 'Building Occupancy',
          value: `${m3.kpis.occupancy_rate_pct}% (${m3.kpis.total_occupancy} / ${m3.kpis.total_capacity})`,
          delta:
            m3.kpis.overcrowded_zones_count > 0
              ? `${m3.kpis.overcrowded_zones_count} crowded zone(s) need balancing`
              : 'All zones within safe capacity',
          tone: m3.kpis.overcrowded_zones_count > 0 ? 'amber' : 'blue',
        },
        {
          label: 'Visitors on Site',
          value: `${m3.kpis.active_visitors} Visitors`,
          delta:
            flaggedVisitorsCount > 0
              ? `${flaggedVisitorsCount} flagged for escort or sign-out check`
              : 'All visitor passes verified',
          tone: flaggedVisitorsCount > 0 ? 'amber' : 'emerald',
        },
        {
          label: 'Security & Rule Alerts',
          value: `${openEvents.length} Open / ${m3.kpis.security_events_count} Total`,
          delta: `${triggeredRules.length} of 10 rules triggered (${m3.kpis.unauthorized_access_count} access alerts)`,
          tone: openEvents.length > 0 ? 'rose' : 'slate',
        },
        {
          label: '7-Day Forecast Accuracy',
          value: `${m3.benchmark.accuracy_pct}%`,
          delta: `Target 80%+ · Average variance ±${m3.benchmark.mae_people} people`,
          tone: 'emerald',
        },
      ],
      tables: [
        {
          title: 'Space Usage by Zone',
          columns: ['Zone', 'Area Type', 'Seats Used', 'Occupancy', 'Status'],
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
          title: 'Security Rules Engine Summary (R1–R10)',
          columns: ['Rule', 'Rule Name', 'Focus Area', 'Priority', 'Status', 'Matches & Latest Area'],
          rows: orderedRules.map((r) => [
            r.rule_code,
            r.rule_name,
            r.category,
            r.severity,
            r.status,
            r.matches_count > 0
              ? `${r.matches_count} match${r.matches_count > 1 ? 'es' : ''}${
                  r.last_zone ? ` · ${r.last_zone}` : ''
                }`
              : 'No active triggers',
          ]),
        },
        {
          title: 'Security & Access Incident Log',
          columns: ['Time', 'Location', 'Rule & Incident', 'Badge / Camera', 'Priority & Status'],
          rows: m3.security_events
            .filter((s) =>
              matchesZone(`${s.zone_name} ${s.event_type} ${s.rule_code || ''} ${s.details}`)
            )
            .slice(0, 10)
            .map((s) => [
              String(s.occurred_at).slice(0, 16).replace('T', ' '),
              isAllScope ? `${s.zone_name} (${s.facility_id})` : s.zone_name,
              s.rule_code ? `[${s.rule_code}] ${s.event_type}` : s.event_type,
              s.camera_or_badge,
              `${s.severity} · ${s.status}`,
            ]),
        },
      ],
      recommendations: plainRecs.slice(0, 3),
    };
  }

  if (input.reportType === 'FACILITY_INTELLIGENCE') {
    const overview = getCostExecutiveOverview(scopeFacilityId);
    const analytics = getExecutiveAnalytics(scopeFacilityId);
    const roi = getRoiReport(scopeFacilityId);
    const maintKpis = getMaintenanceKpis(scopeFacilityId);
    const maintForecast = getPredictiveHealthForecast(scopeFacilityId);
    const m3 = getOccupancySecurityOverview(scopeFacilityId);

    const facIds = isAllScope ? ['FAC-001', 'FAC-002', 'FAC-003'] : [scopeFacilityId];
    let totalEnergyKwh = 0;
    let avgEnergyEff = 0;
    let totalAnomalies = 0;
    for (const fid of facIds) {
      try {
        const ek = getSummaryKpis(fid, 7);
        const anom = detectEnergyAnomalies(fid);
        totalEnergyKwh += ek.total_energy_kwh;
        avgEnergyEff += ek.efficiency_score_pct;
        totalAnomalies += anom.detected.length;
      } catch {
        totalEnergyKwh += 22000;
        avgEnergyEff += 84;
      }
    }
    avgEnergyEff = Math.round(avgEnergyEff / Math.max(1, facIds.length));

    const pendingRecs = overview.recommendations.filter((r) => r.status === 'Pending');
    const underusedVendors = overview.vendor_contracts.filter((v) => v.action_tag !== 'Optimal');

    const recommendations: string[] = [
      ...analytics.cross_agent_correlations
        .slice(0, 2)
        .map(
          (c) =>
            `[${c.source_agents.join('→')}] ${c.title} (${c.facility_id}) — ~$${c.estimated_monthly_impact_usd.toLocaleString()}/mo impact via ${c.recommended_playbook}.`
        ),
      ...(pendingRecs[0]
        ? [
            `[${pendingRecs[0].rec_id}] ${pendingRecs[0].title} (${pendingRecs[0].facility_id}) — saves $${pendingRecs[0].monthly_savings_usd.toLocaleString()}/mo ($${pendingRecs[0].annual_savings_usd.toLocaleString()}/yr, ${pendingRecs[0].payback_months} mo payback).`,
          ]
        : underusedVendors[0]
        ? [
            `[${underusedVendors[0].vendor_id}] ${underusedVendors[0].action_tag} ${underusedVendors[0].vendor_name} (${underusedVendors[0].utilization_pct}% utilized) — reclaims $${underusedVendors[0].reclaimable_usd.toLocaleString()}/mo.`,
          ]
        : [
            `Sustain autonomous M1–M4 orchestration playbooks across ${scopeName} to lock in $${overview.kpis.annualized_savings_usd.toLocaleString()}/yr OPEX savings.`,
          ]),
    ].slice(0, 4);

    return {
      reportType: input.reportType,
      title: 'Unified Facility Intelligence Report',
      subtitle:
        'Cross-agent executive synthesis across Energy (M1), Maintenance (M2), Occupancy & Security (M3), and Cost/ROI (M4)',
      targetDepartment: 'EXECUTIVE_COST',
      facilityId: scopeFacilityId,
      facilityName: scopeName,
      facilityLocation: scopeLocation,
      dateRange: input.dateRange,
      periodLabel,
      generatedAt,
      executiveSummary: `Across ${scopeName} during the ${periodLabel.toLowerCase()}, the composite Facility Health Score stands at ${overview.kpis.composite_facility_health_score}/100 (Energy ${analytics.domain_scores.energy}, Maintenance ${analytics.domain_scores.maintenance}, Occupancy/Security ${analytics.domain_scores.occupancy_security}, Cost/Budget ${analytics.domain_scores.cost_budget}). Live AI operations delivered $${overview.kpis.total_monthly_savings_usd.toLocaleString()}/mo ($${overview.kpis.annualized_savings_usd.toLocaleString()}/yr) in OPEX savings with ${overview.kpis.cross_agent_roi_pct}% cross-agent ROI (${overview.kpis.budget_compliance_status}), while monitoring ${maintKpis.assets_monitored} assets, ${Math.round(totalEnergyKwh).toLocaleString()} kWh (7d), and ${m3.kpis.occupancy_rate_pct}% occupancy.${zoneClause}`,
      kpis: [
        {
          label: 'Composite Health Score',
          value: `${overview.kpis.composite_facility_health_score} / 100`,
          delta: `M1 ${analytics.domain_scores.energy} · M2 ${analytics.domain_scores.maintenance} · M3 ${analytics.domain_scores.occupancy_security} · M4 ${analytics.domain_scores.cost_budget}`,
          tone: overview.kpis.composite_facility_health_score >= 80 ? 'emerald' : 'amber',
        },
        {
          label: 'Monthly & Annual OPEX Savings',
          value: `$${overview.kpis.total_monthly_savings_usd.toLocaleString()}/mo`,
          delta: `$${overview.kpis.annualized_savings_usd.toLocaleString()}/yr · ${overview.kpis.cost_reduction_pct}% OPEX cut`,
          tone: 'emerald',
        },
        {
          label: 'Cross-Agent ROI & Tariff Avoided',
          value: `${overview.kpis.cross_agent_roi_pct}% ROI`,
          delta: `$${overview.kpis.peak_tariff_avoided_usd.toLocaleString()}/mo peak avoided · ${roi.roi_summary.avg_payback_months} mo payback`,
          tone: 'blue',
        },
        {
          label: 'Energy & Asset Reliability',
          value: `${avgEnergyEff}% Eff · ${maintForecast.composite_score}/100 Maint`,
          delta: `${totalAnomalies} energy anomalies · ${maintKpis.health_distribution.critical_count} critical assets`,
          tone: maintKpis.health_distribution.critical_count > 0 ? 'amber' : 'blue',
        },
        {
          label: 'Occupancy & Security Posture',
          value: `${m3.kpis.occupancy_rate_pct}% Occ · ${m3.kpis.open_security_events_count} Open Alerts`,
          delta: `${m3.benchmark.accuracy_pct}% 7d forecast accuracy`,
          tone: m3.kpis.open_security_events_count > 3 ? 'rose' : 'slate',
        },
        {
          label: 'Budget & Vendor Reclaimable',
          value: `${overview.kpis.budget_compliance_status} (${overview.kpis.budget_variance_pct}%)`,
          delta: `$${overview.kpis.reclaimable_vendor_usd.toLocaleString()}/mo vendor savings available`,
          tone: 'amber',
        },
      ],
      tables: [
        {
          title: 'Cross-Agent Health & Savings Matrix (M1–M4)',
          columns: ['Agent', 'Health Score', 'Status', 'Monthly Savings', 'Live Signals & Summary'],
          rows: overview.cross_agent_matrix.map((row) => [
            `${row.agent_code} · ${row.agent_name}`,
            `${row.health_score}/100`,
            row.status,
            `$${row.monthly_savings_usd.toLocaleString()}`,
            row.summary,
          ]),
        },
        {
          title: 'Building Portfolio Cross-Agent Benchmark',
          columns: ['Building', 'Health', 'Budget vs. Actual', 'Monthly Savings', 'Energy / Maint / Occ', 'Vendor Reclaimable'],
          rows: overview.building_benchmarks.map((b) => [
            b.facility_name,
            `${b.health_score}/100`,
            `$${b.actual_spend_usd.toLocaleString()} / $${b.monthly_budget_usd.toLocaleString()}`,
            `$${b.monthly_savings_usd.toLocaleString()}`,
            `${b.efficiency_score_pct}% / ${b.maintenance_score} / ${b.occupancy_rate_pct}%`,
            `$${b.reclaimable_vendor_usd.toLocaleString()}`,
          ]),
        },
        {
          title: 'Cross-Agent Correlations & Playbooks',
          columns: ['Agents', 'Building', 'Correlation Insight', 'Est. Impact', 'Recommended Playbook'],
          rows: analytics.cross_agent_correlations
            .filter((c) => matchesZone(`${c.title} ${c.description}`))
            .map((c) => [
              c.source_agents.join(' → '),
              c.facility_id,
              `${c.title} (${c.severity})`,
              `$${c.estimated_monthly_impact_usd.toLocaleString()}/mo`,
              c.recommended_playbook,
            ]),
        },
        {
          title: 'Cost & Vendor Optimization Queue',
          columns: ['ID', 'Scope', 'Initiative / Vendor', 'Monthly Impact', 'Status / Strategy'],
          rows: [
            ...overview.recommendations
              .filter((r) => matchesZone(`${r.title} ${r.target_asset_or_zone}`))
              .slice(0, 5)
              .map((r) => [
                r.rec_id,
                r.facility_id,
                `${r.title} (${r.source_agent})`,
                `$${r.monthly_savings_usd.toLocaleString()}/mo`,
                `${r.status} · ${r.payback_months} mo payback`,
              ]),
            ...overview.vendor_contracts
              .filter((v) => matchesZone(`${v.vendor_name} ${v.service_domain}`))
              .slice(0, 4)
              .map((v) => [
                v.vendor_id,
                v.facility_id,
                `${v.vendor_name} (${v.utilization_pct}% util)`,
                `$${v.reclaimable_usd.toLocaleString()}/mo`,
                `${v.action_tag} (SLA ${v.sla_score_pct}%)`,
              ]),
          ],
        },
      ],
      recommendations,
      crossAgentHighlights: {
        composite_facility_health_score: overview.kpis.composite_facility_health_score,
        domain_scores: analytics.domain_scores,
        total_monthly_budget_usd: overview.kpis.total_monthly_budget_usd,
        total_actual_spend_usd: overview.kpis.total_actual_spend_usd,
        total_monthly_savings_usd: overview.kpis.total_monthly_savings_usd,
        annualized_savings_usd: overview.kpis.annualized_savings_usd,
        cross_agent_roi_pct: overview.kpis.cross_agent_roi_pct,
        reclaimable_vendor_usd: overview.kpis.reclaimable_vendor_usd,
        budget_compliance_status: overview.kpis.budget_compliance_status,
        energy_efficiency_pct: avgEnergyEff,
        total_energy_kwh_7d: Math.round(totalEnergyKwh),
        maintenance_composite_score: maintForecast.composite_score,
        assets_monitored: maintKpis.assets_monitored,
        occupancy_rate_pct: m3.kpis.occupancy_rate_pct,
        open_security_events_count: m3.kpis.open_security_events_count,
        correlations_count: analytics.cross_agent_correlations.length,
        orchestration_events_count: overview.orchestration_logs.length,
      },
    };
  }

  if (input.reportType === 'EXECUTIVE_COST_ROI') {
    const overview = getCostExecutiveOverview(scopeFacilityId);
    const roi = getRoiReport(scopeFacilityId);
    const analytics = getExecutiveAnalytics(scopeFacilityId);

    const pendingRecs = overview.recommendations.filter((r) => r.status === 'Pending');
    const underusedVendors = overview.vendor_contracts.filter((v) => v.action_tag !== 'Optimal');

    const recommendations: string[] = [
      ...pendingRecs
        .slice(0, 2)
        .map(
          (r) =>
            `[${r.rec_id}] ${r.title} (${r.facility_id}) — execute to save $${r.monthly_savings_usd.toLocaleString()}/mo ($${r.annual_savings_usd.toLocaleString()}/yr, ${r.payback_months} mo payback).`
        ),
      ...underusedVendors
        .slice(0, 2)
        .map(
          (v) =>
            `[${v.vendor_id}] ${v.action_tag} ${v.vendor_name} (${v.facility_id}, ${v.utilization_pct}% utilized) — reclaim $${v.reclaimable_usd.toLocaleString()}/mo in idle retainer spend.`
        ),
    ].slice(0, 3);

    if (recommendations.length === 0) {
      recommendations.push(
        `Sustain current cross-agent cost automation across ${scopeName} ($${overview.kpis.total_monthly_savings_usd.toLocaleString()}/mo realized savings).`
      );
    }

    return {
      reportType: input.reportType,
      title: 'Facility Financial & Cost Optimization ROI Report',
      subtitle:
        'Live OPEX budget compliance, cross-agent savings ledger, and vendor contract governance',
      targetDepartment: 'EXECUTIVE_COST',
      facilityId: scopeFacilityId,
      facilityName: scopeName,
      facilityLocation: scopeLocation,
      dateRange: input.dateRange,
      periodLabel,
      generatedAt,
      executiveSummary: `${scopeName} achieved a Composite Facility Health Score of ${overview.kpis.composite_facility_health_score}/100 and ${overview.kpis.cost_reduction_pct.toFixed(1)}% OPEX reduction, saving $${overview.kpis.total_monthly_savings_usd.toLocaleString()}/mo ($${overview.kpis.annualized_savings_usd.toLocaleString()}/yr) against a $${overview.kpis.total_monthly_budget_usd.toLocaleString()} monthly budget (${overview.kpis.budget_variance_pct}% variance · ${overview.kpis.budget_compliance_status}). Cross-agent ROI reached ${overview.kpis.cross_agent_roi_pct}% with $${overview.kpis.peak_tariff_avoided_usd.toLocaleString()}/mo in peak tariffs avoided and $${overview.kpis.reclaimable_vendor_usd.toLocaleString()}/mo reclaimable from vendor retainers.${zoneClause}`,
      kpis: [
        {
          label: 'Monthly & Annualized Savings',
          value: `$${overview.kpis.total_monthly_savings_usd.toLocaleString()}/mo`,
          delta: `$${overview.kpis.annualized_savings_usd.toLocaleString()} annualized (${overview.kpis.cost_reduction_pct}% cut)`,
          tone: 'emerald',
        },
        {
          label: 'OPEX Budget vs. Projected EOM',
          value: `$${overview.kpis.total_projected_eom_usd.toLocaleString()} / $${overview.kpis.total_monthly_budget_usd.toLocaleString()}`,
          delta: `${overview.kpis.budget_variance_pct}% variance · ${overview.kpis.budget_compliance_status}`,
          tone: overview.kpis.budget_variance_pct <= 0 ? 'emerald' : 'amber',
        },
        {
          label: 'Cross-Agent & Net ROI',
          value: `${overview.kpis.cross_agent_roi_pct}% (${roi.roi_summary.net_roi_pct}% Net)`,
          delta: `$${overview.kpis.peak_tariff_avoided_usd.toLocaleString()} peak tariffs avoided · ${roi.roi_summary.avg_payback_months} mo payback`,
          tone: 'blue',
        },
        {
          label: 'Vendor Reclaimable & Health',
          value: `$${overview.kpis.reclaimable_vendor_usd.toLocaleString()}/mo · ${overview.kpis.composite_facility_health_score}/100`,
          delta: `$${roi.roi_summary.pending_potential_usd.toLocaleString()}/mo pending potential`,
          tone: 'amber',
        },
      ],
      tables: [
        {
          title: 'Live OPEX Budget & AI Savings Ledger',
          columns: ['Building / Category', 'Monthly Budget', 'Actual Spend', 'Projected EOM', 'AI Savings'],
          rows: overview.opex_ledger
            .filter((row) => matchesZone(`${row.category} ${row.facility_id}`))
            .map((row) => [
              isAllScope ? `${row.facility_id} · ${row.category}` : row.category,
              `$${row.monthly_budget_usd.toLocaleString()}`,
              `$${row.actual_spend_usd.toLocaleString()}`,
              `$${row.projected_eom_usd.toLocaleString()}`,
              `$${row.ai_savings_usd.toLocaleString()}`,
            ]),
        },
        {
          title: 'Cost Optimization Recommendations (M1–M4)',
          columns: ['Rec ID', 'Initiative', 'Agent / Scope', 'Monthly Savings', 'Payback & Status'],
          rows: overview.recommendations
            .filter((r) => matchesZone(`${r.title} ${r.target_asset_or_zone}`))
            .map((r) => [
              r.rec_id,
              r.title,
              `${r.source_agent} · ${r.facility_id}`,
              `$${r.monthly_savings_usd.toLocaleString()}/mo ($${r.annual_savings_usd.toLocaleString()}/yr)`,
              `${r.payback_months} mo · ${r.status}`,
            ]),
        },
        {
          title: 'Vendor Contract Utilization & SLA Governance',
          columns: ['Vendor', 'Domain', 'Retainer', 'Util / SLA', 'Reclaimable & Action'],
          rows: overview.vendor_contracts
            .filter((v) => matchesZone(`${v.vendor_name} ${v.service_domain}`))
            .map((v) => [
              isAllScope ? `${v.vendor_name} (${v.facility_id})` : v.vendor_name,
              v.service_domain,
              `$${v.monthly_retainer_usd.toLocaleString()}/mo`,
              `${v.utilization_pct}% util · ${v.sla_score_pct}% SLA`,
              `$${v.reclaimable_usd.toLocaleString()}/mo · ${v.action_tag}`,
            ]),
        },
      ],
      recommendations,
      crossAgentHighlights: {
        composite_facility_health_score: overview.kpis.composite_facility_health_score,
        domain_scores: analytics.domain_scores,
        net_roi_pct: roi.roi_summary.net_roi_pct,
        pending_potential_usd: roi.roi_summary.pending_potential_usd,
      },
    };
  }

  throw new Error(`Unsupported reportType '${String(input.reportType)}'`);
}

export function generateJsonReport(report: CompiledReportData): string {
  return JSON.stringify(report, null, 2);
}

export function saveReportHistory(input: {
  report: CompiledReportData;
  format: ReportDocumentFormat;
}): M4ReportHistoryRecord {
  ensureReportHistoryTable();
  const reportId = `RPT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const createdAt = new Date().toISOString();
  const payloadJson = JSON.stringify(input.report);

  db.prepare(
    `INSERT INTO M4_REPORT_HISTORY
     (report_id, report_type, facility_id, date_range, format, title, executive_summary, payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    reportId,
    input.report.reportType,
    input.report.facilityId,
    input.report.dateRange,
    input.format,
    input.report.title,
    input.report.executiveSummary,
    payloadJson,
    createdAt
  );

  return {
    report_id: reportId,
    report_type: input.report.reportType,
    facility_id: input.report.facilityId,
    date_range: input.report.dateRange,
    format: input.format,
    title: input.report.title,
    executive_summary: input.report.executiveSummary,
    payload_json: payloadJson,
    created_at: createdAt,
  };
}

export function listReportHistory(
  facilityId?: string,
  limit = 20
): M4ReportHistoryRecord[] {
  ensureReportHistoryTable();
  const safeLimit = Math.max(1, Math.min(200, Math.floor(Number(limit) || 20)));
  const rawScope = (facilityId || '').trim().toUpperCase();

  if (!rawScope || rawScope === 'ALL') {
    return db
      .prepare(
        `SELECT report_id, report_type, facility_id, date_range, format, title, executive_summary, created_at
         FROM M4_REPORT_HISTORY
         ORDER BY created_at DESC, rowid DESC
         LIMIT ?`
      )
      .all(safeLimit) as M4ReportHistoryRecord[];
  }

  return db
    .prepare(
      `SELECT report_id, report_type, facility_id, date_range, format, title, executive_summary, created_at
       FROM M4_REPORT_HISTORY
       WHERE facility_id = ?
       ORDER BY created_at DESC, rowid DESC
       LIMIT ?`
    )
    .all(rawScope, safeLimit) as M4ReportHistoryRecord[];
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

      const drawTableHeader = () => {
        doc.rect(44, y, contentW, 22).fill('#EFF6FF');
        tbl.columns.forEach((col, cIdx) => {
          doc
            .fillColor('#1E3A8A')
            .font('Helvetica-Bold')
            .fontSize(8)
            .text(col, 49 + cIdx * cellW, y + 7, { width: cellW - 10, ellipsis: true });
        });
        y += 22;
      };

      drawTableHeader();

      // Table Rows with automatic wrapping height and repeated header on page breaks
      tbl.rows.forEach((rowVals, rIdx) => {
        doc.font('Helvetica').fontSize(8);
        const rowHeights = rowVals.map((val) =>
          doc.heightOfString(val || '—', { width: cellW - 10, lineGap: 1.5 })
        );
        const rowH = Math.max(22, Math.ceil(Math.max(...rowHeights) + 12));

        if (y + rowH > doc.page.height - 56) {
          doc.addPage();
          y = 48;
          drawTableHeader();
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
                tableHeader: true,
                children: tbl.columns.map(
                  (col) =>
                    new TableCell({
                      shading: { fill: 'EFF6FF', type: ShadingType.CLEAR },
                      margins: { top: 90, bottom: 90, left: 110, right: 110 },
                      children: [
                        new Paragraph({
                          children: [new TextRun({ text: col, bold: true, size: 18, color: '1E3A8A' })],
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
                          margins: { top: 80, bottom: 80, left: 110, right: 110 },
                          borders: {
                            bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
                          },
                          children: [new Paragraph({ children: [new TextRun({ text: cellVal, size: 18 })] })],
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
