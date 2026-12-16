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

function friendlyFacName(id: string): string {
  switch ((id || '').toUpperCase()) {
    case 'FAC-001':
      return 'Building A';
    case 'FAC-002':
      return 'Building B';
    case 'FAC-003':
      return 'Building C';
    case 'ALL':
      return 'All Buildings';
    default:
      return id;
  }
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
    'v4',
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
Write a short, easy-to-read summary and 3 simple next steps for this all-building report.

Building: ${baseReport.facilityName}
Time Period: ${baseReport.periodLabel}

Main Numbers:
${kpiText}

System Details:
${tableText}
`.trim()
    : isCostRoiReport
    ? `
Write a short, easy-to-read summary and 3 simple money-saving steps for this budget and savings report.

Building: ${baseReport.facilityName}
Time Period: ${baseReport.periodLabel}

Main Numbers:
${kpiText}

Budgets, Saving Plans & Vendor Checks:
${tableText}
`.trim()
    : isMaintReport
    ? `
Write a short, easy-to-read summary and 3 simple next steps for this machine health and repairs report.

Building: ${baseReport.facilityName}
Time Period: ${baseReport.periodLabel}

Main Numbers:
${kpiText}

Machine Health & Repair Tasks:
${tableText}
`.trim()
    : isOccSecReport
    ? `
Write a short, easy-to-read summary and 3 simple next steps for this rooms and security report.

Building: ${baseReport.facilityName}
Time Period: ${baseReport.periodLabel}

Main Numbers:
${kpiText}

Rooms, Safety Rules (R1-R10) & Security Events:
${tableText}
`.trim()
    : `
Write a short, easy-to-read summary and 3 simple next steps for this building energy report.

Building: ${baseReport.facilityName}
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
            ? 'Write an all-building report in simple, clear, everyday English that anyone can understand. Never use technical or finance jargon (avoid words like OPEX, arbitrage, tariff, retainer, telemetry, utilization, posture, orchestration, or composite), and always call buildings Building A, Building B, or Building C (never FAC-001/002/003). Always write all money amounts in Indian Rupees (₹), never dollars ($) or USD. Cite exact numbers from the prompt (overall score, energy score, machine health, how full rooms are, monthly rupee savings, return %, and unused vendor spend). Return strict JSON with executiveSummary (2 to 3 short, clear sentences) and recommendations (array of 3 simple steps formatted as "Step — Expected benefit").'
            : isCostRoiReport
            ? 'Write a money-saved and budget report in simple, clear, everyday English that anyone can understand. Never use finance or technical jargon (avoid OPEX, EOM variance, arbitrage, tariff, retainer, utilization, SLA, or reclaimable), and always call buildings Building A, Building B, or Building C (never FAC-001/002/003). Always write all money amounts in Indian Rupees (₹), never dollars ($) or USD. Cite exact rupee budgets, spent so far, expected month-end difference, monthly/yearly savings, unused vendor fees, and return % from the prompt. Return strict JSON with executiveSummary (2 to 3 short, clear sentences) and recommendations (array of 3 clear steps formatted as "Step — Expected savings & payback").'
            : isMaintReport
            ? 'Write a machine health and repairs report in simple, clear, everyday English that anyone can read quickly. Avoid technical jargon, use short sentences, call buildings Building A/B/C (never FAC-001/002/003), and cite exact numbers from the prompt (health scores, vibration in mm/s, temperature in °C, remaining hours, repair ticket numbers, and ₹ savings). Return strict JSON with executiveSummary (2 to 3 clear sentences) and recommendations (array of 3 practical next steps formatted as "Step — Expected result").'
            : isOccSecReport
            ? 'Write a rooms and security report in simple, clear, everyday English that anyone can skim quickly. Use short, direct sentences, explain any triggered safety rules (such as R8 sneaking in behind someone, R9 visitor staying too long, or R10 expired badge) in plain words, call buildings Building A/B/C (never FAC-001/002/003), and cite exact numbers from the prompt (how full %, people vs. seats, guests on site, forecast accuracy %, and open alerts). Return strict JSON with executiveSummary (2 to 3 clear sentences) and recommendations (array of 3 practical next steps formatted as "Step — Expected result").'
            : 'Write a building energy report in simple, clear, everyday English with no technical jargon. Use short, direct sentences, call buildings Building A/B/C (never FAC-001/002/003), and keep exact figures from the prompt (MWh, kW, %, °C, kg CO2). Return strict JSON with executiveSummary (2 to 3 clear sentences covering total power used, main power users, efficiency score, and carbon cut) and recommendations (array of 3 practical next steps formatted as "Step — Expected result").',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: {
                type: Type.STRING,
                description:
                  '2 to 3 short, clear sentences in simple everyday English summarizing key numbers and status.',
              },
              recommendations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  '3 short, practical next steps written in simple everyday English.',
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
    selectedZones.length > 0 ? `Selected Areas: ${selectedZones.join(', ')}` : '';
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
      scopeName: 'All Buildings (Building A, B & C)',
      scopeLocation: 'Palo Alto Campus (Buildings A, B & C)',
    };
  }
  const facRecord =
    getFacility(normalized) || listFacilities().find((f) => f.facility_id === normalized);
  return {
    scopeFacilityId: normalized,
    isAllScope: false,
    scopeName: facRecord?.name || friendlyFacName(normalized),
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
        title: 'Energy & Carbon Savings Report',
        subtitle:
          'Power used across buildings, system breakdown, and simple ways to save',
        targetDepartment: 'ENERGY',
        facilityId: 'ALL',
        facilityName: scopeName,
        facilityLocation: scopeLocation,
        dateRange: input.dateRange,
        periodLabel,
        generatedAt,
        executiveSummary: `Over the ${periodLabel.toLowerCase()}, Buildings A, B, and C used ${totalMwh} MWh of electricity with a combined top draw of ${totalPeakKw} kW. Cooling and heating averaged ${avgHvacPct}% of power use and lighting averaged ${avgLightPct}%, giving an efficiency score of ${avgEff}/100 and cutting carbon by ${avgCarbonPct}% (${totalCarbonKg.toLocaleString()} kg CO₂ tracked).${zoneClause}`,
        kpis: [
          {
            label: 'Total Power Used',
            value: `${totalMwh} MWh`,
            delta: `${totalKwh.toLocaleString()} kWh across all buildings`,
            tone: 'blue',
          },
          {
            label: 'Combined Top Power Draw',
            value: `${totalPeakKw} kW`,
            delta: 'Across Buildings A, B & C',
            tone: 'slate',
          },
          {
            label: 'Cooling vs. Lights Split',
            value: `${avgHvacPct}% / ${avgLightPct}%`,
            delta: 'Average across buildings',
            tone: 'amber',
          },
          {
            label: 'Efficiency & Carbon Cut',
            value: `${avgEff}/100 · -${avgCarbonPct}% CO₂`,
            delta: `${totalCarbonKg.toLocaleString()} kg CO₂ tracked`,
            tone: 'emerald',
          },
        ],
        tables: [
          {
            title: 'Power Use by Building',
            columns: ['Building', 'Top Power', 'Daily kWh', 'Cooling / Lights', 'Efficiency Score'],
            rows: bm.buildings.map((b) => [
              b.label,
              `${b.peak_kw} kW`,
              `${b.daily_kwh.toLocaleString()} kWh`,
              `${b.hvac_pct}% / ${b.lighting_pct}%`,
              `${b.efficiency_score}/100`,
            ]),
          },
          {
            title: 'Power Use by System',
            columns: ['System', 'Share', 'Est. Power Used', 'How It Runs'],
            rows: [
              [
                'Heating & Cooling (HVAC)',
                `${avgHvacPct}%`,
                `${Math.round(totalKwh * (avgHvacPct / 100)).toLocaleString()} kWh`,
                'Smart Cooling Schedule',
              ],
              [
                'Indoor Lighting',
                `${avgLightPct}%`,
                `${Math.round(totalKwh * (avgLightPct / 100)).toLocaleString()} kWh`,
                'Auto Daylight & Motion Dimming',
              ],
              [
                'Computers & Wall Outlets',
                `${avgEquipPct}%`,
                `${Math.round(totalKwh * (avgEquipPct / 100)).toLocaleString()} kWh`,
                'After-Hours Power Off',
              ],
              [
                'Other & Standby Power',
                `${avgOtherPct}%`,
                `${Math.round(totalKwh * (avgOtherPct / 100)).toLocaleString()} kWh`,
                'Normal Watch',
              ],
            ],
          },
        ],
        recommendations: [
          'Run Chiller #2 cooling earlier in Building A (2 PM–5 PM) to cut afternoon peak electric fees.',
          'Turn down heating and cooling in quiet rooms in Building B and Building C after 6 PM.',
          'Keep automatic window-light dimming turned on across East Lab and Main Office.',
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
            'Lower Chiller #2 cooling by 12% between 2:00 PM and 4:00 PM to save around ₹3,450 a day during peak power rates.',
            input.liveOverrides?.anomalyResolved
              ? 'Keep the 12% cooling cut in Zone B (VAV-B-04), which has kept afternoon power draw steady.'
              : 'Lower Zone B cooling (VAV-B-04) by 12% now to fix the 2:30 PM power spike.',
            'Keep automatic daylight and hallway motion dimming on to cut wasted daytime lighting power.',
          ]
        : facility.facility_id === 'FAC-002'
        ? [
            'Stagger Building B cooling units from 2:00 PM to 4:00 PM to avoid extra peak power fees.',
            'Raise cooling temperatures by 0.5°C in empty Building B rooms after 6:00 PM to save evening power.',
            'Keep hallway motion dimming on so lighting stays near 22% of total power use.',
          ]
        : [
            'Keep East Lab automatic window dimming on to hold a 16% drop in daytime lighting power.',
            'Schedule non-essential lab bench gear to power down automatically after 7:00 PM.',
            'Watch afternoon cooling around 2:00 PM to keep Building C total power below 270 kW.',
          ];

    return {
      reportType: input.reportType,
      title: 'Energy & Carbon Savings Report',
      subtitle: 'Power used, system breakdown, and simple ways to save',
      targetDepartment: 'ENERGY',
      facilityId: facility.facility_id,
      facilityName: facility.name,
      facilityLocation: facility.location,
      dateRange: input.dateRange,
      periodLabel,
      generatedAt,
      executiveSummary: `Over the ${periodLabel.toLowerCase()}, ${facility.name} used ${totalMwh} MWh of electricity with a top draw of ${peakKw} kW. Cooling and heating used ${hvacPct}% of total power and lighting used ${lightingPct}%, earning an efficiency score of ${effScore}/100 and cutting ${carbonKg.toLocaleString()} kg of CO₂ (${carbonPct.toFixed(1)}% lower).${zoneClause}`,
      kpis: [
        { label: 'Total Power Used', value: `${totalMwh} MWh`, delta: '8.2% below normal', tone: 'blue' },
        {
          label: 'Top Power Draw',
          value: `${peakKw} kW`,
          delta:
            facility.facility_id === 'FAC-001' && !input.liveOverrides?.anomalyResolved
              ? '2:30 PM spike spotted'
              : 'Inside normal range',
          tone: 'slate',
        },
        { label: 'Cooling vs. Lights Split', value: `${hvacPct}% / ${lightingPct}%`, delta: 'Main power users', tone: 'amber' },
        { label: 'Efficiency & Carbon Cut', value: `${effScore}/100 · -${carbonPct}% CO₂`, delta: `${carbonKg.toLocaleString()} kg CO₂ saved`, tone: 'emerald' },
      ],
      tables: [
        {
          title: 'Power Used by Building System',
          columns: ['System', 'Share', 'Power Used', 'How It Runs'],
          rows: [
            ['Heating & Cooling (HVAC)', `${hvacPct}%`, `${Math.round(Number(totalMwh) * 1000 * (hvacPct / 100)).toLocaleString()} kWh`, `Target ${input.liveOverrides?.hvacSetpoint?.toFixed(1) ?? '22.5'}°C · High Efficiency`],
            ['Indoor Lighting', `${lightingPct}%`, `${Math.round(Number(totalMwh) * 1000 * (lightingPct / 100)).toLocaleString()} kWh`, 'Auto Daylight Dimming On'],
            ['Computers & Wall Outlets', `${equipPct}%`, `${Math.round(Number(totalMwh) * 1000 * (equipPct / 100)).toLocaleString()} kWh`, 'After-Hours Power Off'],
            ['Other & Standby Systems', `${otherPct}%`, `${Math.round(Number(totalMwh) * 1000 * (otherPct / 100)).toLocaleString()} kWh`, 'Normal Standby'],
          ],
        },
        {
          title: 'Open Energy Alerts',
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
    const scopeName = isAllScope ? 'All Buildings (Building A, B & C)' : facility.name;
    const scopeLocation = isAllScope ? 'Palo Alto Campus (Buildings A, B & C)' : facility.location;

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
        ? `Across ${kpisLive.assets_monitored} checked machines in ${scopeName}, the overall Machine Health Score is ${forecastLive.composite_score}/100, with ${forecastLive.high_risk_count} urgent and ${forecastLive.warning_count} watch machines. The top near-term risk is ${topForecast.asset_name} (${topForecast.failure_probability_7d}% 7-day breakdown risk, ~${topForecast.predicted_rul_hours} hours left because of ${topForecast.primary_risk_driver}). Doing the early repair work lifts the 7-day health score from ${forecastLive.projected_score_7d}/100 to ${forecastLive.projected_score_mitigated_7d}/100.${zoneClause}`
        : `All ${kpisLive.assets_monitored} checked machines in ${scopeName} have an overall Machine Health Score of ${forecastLive.composite_score}/100 across ${forecastLive.telemetry_readings_analyzed.toLocaleString()} sensor checks, with ${activeWos.length} open repair tasks.${zoneClause}`;

    const dynamicRecs =
      forecastLive.preventative_tasks.length > 0
        ? forecastLive.preventative_tasks
            .slice(0, 3)
            .map(
              (t) =>
                `[${t.priority}] ${t.asset_name}: ${t.title} — book within ${t.recommended_window} to save ~${t.downtime_avoided_hours} hours of downtime (est. ₹${t.estimated_cost_inr.toLocaleString('en-IN')}).`
            )
        : [
            `Keep regular vibration and heat checks running across ${scopeName}.`,
            topTask
              ? `${topTask.asset_name}: ${topTask.title}.`
              : 'Check seasonal oil and air-filter replacement schedules.',
            'Keep early-warning alerts turned on for the Maintenance Manager.',
          ];

    return {
      reportType: input.reportType,
      title: 'Machine Health & Repairs Report',
      subtitle: 'Machine health scores, upcoming breakdown risks, and repair tasks',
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
          label: 'Machine Health Score',
          value: `${forecastLive.composite_score} / 100`,
          delta: `7-day outlook: ${forecastLive.projected_score_7d} → ${forecastLive.projected_score_mitigated_7d} after repairs`,
          tone: forecastLive.composite_score >= 75 ? 'emerald' : 'amber',
        },
        {
          label: 'Checked Machines',
          value: `${assetsLive.length} Machines`,
          delta: `${dist.critical_count} Urgent · ${dist.warning_count} Watch · ${dist.excellent_count + dist.good_count} Healthy`,
          tone: dist.critical_count > 0 ? 'rose' : 'blue',
        },
        {
          label: 'Open Repair Tasks',
          value: `${activeWos.length} Open`,
          delta: `${kpisLive.predicted_failures} machine(s) flagged within 7 days`,
          tone: 'amber',
        },
        {
          label: 'Downtime & Money Saved',
          value: `₹${kpisLive.estimated_monthly_savings_inr.toLocaleString('en-IN')}/mo`,
          delta: `${kpisLive.total_downtime_avoided_hours} hours of downtime saved`,
          tone: 'emerald',
        },
      ],
      tables: [
        {
          title: 'Machine Risk & Sensor Check',
          columns: ['Machine ID', 'Machine', 'Health Score', 'Vibration / Heat', '7-Day Risk & Time Left', 'Main Risk Reason'],
          rows: forecastLive.forecasts
            .filter((f) => matchesZone(`${f.asset_name} ${f.location || ''} ${f.primary_risk_driver}`))
            .slice(0, 8)
            .map((f) => [
              f.asset_id,
              isAllScope ? `${f.asset_name} (${friendlyFacName(f.facility_id)})` : f.asset_name,
              `${f.health_score}/100 (${f.health_tier})`,
              `${f.vibration_mm_s.toFixed(2)} mm/s · ${f.temp_c.toFixed(1)}°C`,
              `${f.failure_probability_7d}% · ${f.estimated_failure_window}`,
              f.primary_risk_driver,
            ]),
        },
        {
          title: 'Scheduled Repair Tasks',
          columns: ['Task ID', 'Machine', 'Priority', 'Problem', 'Target Date', 'Status'],
          rows: (workOrdersLive.length > 0 ? workOrdersLive : [])
            .filter((w) => matchesZone(`${w.asset_name} ${w.issue_type}`))
            .slice(0, 8)
            .map((w) => [
              w.work_order_no,
              isAllScope ? `${w.asset_name} (${friendlyFacName(w.facility_id)})` : w.asset_name,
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
    const scopeName = isAllScope ? 'All Buildings (Building A, B & C)' : facility.name;
    const scopeLocation = isAllScope ? 'Palo Alto Campus (Buildings A, B & C)' : facility.location;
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
      title: 'Rooms & Security Report',
      subtitle:
        'How full rooms are, guest sign-ins, 7-day crowd forecast accuracy, and safety rules (R1–R10)',
      targetDepartment: 'SECURITY',
      facilityId: scopeFacilityId,
      facilityName: scopeName,
      facilityLocation: scopeLocation,
      dateRange: input.dateRange,
      periodLabel,
      generatedAt,
      executiveSummary: `Over the ${periodLabel.toLowerCase()}, ${scopeName} was ${m3.kpis.occupancy_rate_pct}% full (${m3.kpis.total_occupancy} of ${m3.kpis.total_capacity} seats used), with ${m3.kpis.active_visitors} guests on site and ${m3.benchmark.accuracy_pct}% crowd forecast accuracy. Security checks logged ${m3.kpis.security_events_count} events (${openEvents.length} still open) and flagged ${triggeredRules.length} of 10 safety rules (R1–R10).${topTriggeredText}${zoneClause}`,
      kpis: [
        {
          label: 'How Full',
          value: `${m3.kpis.occupancy_rate_pct}% (${m3.kpis.total_occupancy} / ${m3.kpis.total_capacity})`,
          delta:
            m3.kpis.overcrowded_zones_count > 0
              ? `${m3.kpis.overcrowded_zones_count} crowded area(s) need space`
              : 'All areas within safe limits',
          tone: m3.kpis.overcrowded_zones_count > 0 ? 'amber' : 'blue',
        },
        {
          label: 'Guests on Site',
          value: `${m3.kpis.active_visitors} Guests`,
          delta:
            flaggedVisitorsCount > 0
              ? `${flaggedVisitorsCount} need escort or sign-out check`
              : 'All guest passes checked',
          tone: flaggedVisitorsCount > 0 ? 'amber' : 'emerald',
        },
        {
          label: 'Security & Rule Alerts',
          value: `${openEvents.length} Open / ${m3.kpis.security_events_count} Total`,
          delta: `${triggeredRules.length} of 10 rules flagged (${m3.kpis.unauthorized_access_count} door alerts)`,
          tone: openEvents.length > 0 ? 'rose' : 'slate',
        },
        {
          label: '7-Day Crowd Forecast Accuracy',
          value: `${m3.benchmark.accuracy_pct}%`,
          delta: `Goal 80%+ · Usually within ±${m3.benchmark.mae_people} people`,
          tone: 'emerald',
        },
      ],
      tables: [
        {
          title: 'Room & Space Usage',
          columns: ['Area', 'Type', 'People / Seats', 'How Full', 'Status'],
          rows: m3.zones
            .filter((z) => matchesZone(`${z.zone_name} ${z.floor_label} ${z.hvac_sync_status}`))
            .slice(0, 8)
            .map((z) => [
              isAllScope ? `${z.zone_name} (${friendlyFacName(z.facility_id)})` : z.zone_name,
              z.category,
              `${z.current_occupancy} / ${z.capacity}`,
              `${z.utilization_pct}%`,
              z.status,
            ]),
        },
        {
          title: 'Safety Rules Check (R1–R10)',
          columns: ['Rule', 'Rule Name', 'Area Type', 'Priority', 'Status', 'Matches & Latest Area'],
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
              : 'Clear',
          ]),
        },
        {
          title: 'Security & Door Event Log',
          columns: ['Time', 'Location', 'Rule & Event', 'Badge / Camera', 'Priority & Status'],
          rows: m3.security_events
            .filter((s) =>
              matchesZone(`${s.zone_name} ${s.event_type} ${s.rule_code || ''} ${s.details}`)
            )
            .slice(0, 10)
            .map((s) => [
              String(s.occurred_at).slice(0, 16).replace('T', ' '),
              isAllScope ? `${s.zone_name} (${friendlyFacName(s.facility_id)})` : s.zone_name,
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
            `${c.title} (${friendlyFacName(c.facility_id)}) — saves ~₹${c.estimated_monthly_impact_usd.toLocaleString('en-IN')}/mo with "${c.recommended_playbook}".`
        ),
      ...(pendingRecs[0]
        ? [
            `${pendingRecs[0].title} (${friendlyFacName(pendingRecs[0].facility_id)}) — saves ₹${pendingRecs[0].monthly_savings_usd.toLocaleString('en-IN')}/mo (₹${pendingRecs[0].annual_savings_usd.toLocaleString('en-IN')}/yr, pays back in ${pendingRecs[0].payback_months} mo).`,
          ]
        : underusedVendors[0]
        ? [
            `Review ${underusedVendors[0].vendor_name} (${underusedVendors[0].utilization_pct}% used) — saves ₹${underusedVendors[0].reclaimable_usd.toLocaleString('en-IN')}/mo in unused fees.`,
          ]
        : [
            `Keep smart checks running across ${scopeName} to lock in ₹${overview.kpis.annualized_savings_usd.toLocaleString('en-IN')}/yr in savings.`,
          ]),
    ].slice(0, 4);

    return {
      reportType: input.reportType,
      title: 'All-Building Summary Report',
      subtitle:
        'Combined overview of Energy Intelligence & Monitoring, Predictive Maintenance System, Occupancy & Security Intelligence, and Cost Optimization & Enterprise',
      targetDepartment: 'EXECUTIVE_COST',
      facilityId: scopeFacilityId,
      facilityName: scopeName,
      facilityLocation: scopeLocation,
      dateRange: input.dateRange,
      periodLabel,
      generatedAt,
      executiveSummary: `Across ${scopeName} over the ${periodLabel.toLowerCase()}, the overall building score is ${overview.kpis.composite_facility_health_score}/100 (Power ${analytics.domain_scores.energy}, Repairs ${analytics.domain_scores.maintenance}, Rooms & Security ${analytics.domain_scores.occupancy_security}, Budget ${analytics.domain_scores.cost_budget}). Smart actions saved ₹${overview.kpis.total_monthly_savings_usd.toLocaleString('en-IN')}/mo (₹${overview.kpis.annualized_savings_usd.toLocaleString('en-IN')}/yr) with a ${overview.kpis.cross_agent_roi_pct}% return (${overview.kpis.budget_compliance_status}), while tracking ${maintKpis.assets_monitored} machines, ${Math.round(totalEnergyKwh).toLocaleString('en-IN')} kWh (7d), and ${m3.kpis.occupancy_rate_pct}% building occupancy.${zoneClause}`,
      kpis: [
        {
          label: 'Overall Building Score',
          value: `${overview.kpis.composite_facility_health_score} / 100`,
          delta: `Energy ${analytics.domain_scores.energy} · Maintenance ${analytics.domain_scores.maintenance} · Occupancy & Security ${analytics.domain_scores.occupancy_security} · Cost ${analytics.domain_scores.cost_budget}`,
          tone: overview.kpis.composite_facility_health_score >= 80 ? 'emerald' : 'amber',
        },
        {
          label: 'Monthly & Yearly Savings',
          value: `₹${overview.kpis.total_monthly_savings_usd.toLocaleString('en-IN')}/mo`,
          delta: `₹${overview.kpis.annualized_savings_usd.toLocaleString('en-IN')}/yr · ${overview.kpis.cost_reduction_pct}% spending cut`,
          tone: 'emerald',
        },
        {
          label: 'Savings Return & Peak Fees Cut',
          value: `${overview.kpis.cross_agent_roi_pct}% Return`,
          delta: `₹${overview.kpis.peak_tariff_avoided_usd.toLocaleString('en-IN')}/mo peak fees saved · ${roi.roi_summary.avg_payback_months} mo payback`,
          tone: 'blue',
        },
        {
          label: 'Power & Machine Health',
          value: `${avgEnergyEff}% Power · ${maintForecast.composite_score}/100 Machines`,
          delta: `${totalAnomalies} power alert(s) · ${maintKpis.health_distribution.critical_count} urgent machine(s)`,
          tone: maintKpis.health_distribution.critical_count > 0 ? 'amber' : 'blue',
        },
        {
          label: 'Rooms & Security Status',
          value: `${m3.kpis.occupancy_rate_pct}% Full · ${m3.kpis.open_security_events_count} Open Alerts`,
          delta: `${m3.benchmark.accuracy_pct}% 7-day crowd forecast accuracy`,
          tone: m3.kpis.open_security_events_count > 3 ? 'rose' : 'slate',
        },
        {
          label: 'Budget & Unused Vendor Spend',
          value: `${overview.kpis.budget_compliance_status} (${overview.kpis.budget_variance_pct}%)`,
          delta: `₹${overview.kpis.reclaimable_vendor_usd.toLocaleString('en-IN')}/mo vendor savings ready`,
          tone: 'amber',
        },
      ],
      tables: [
        {
          title: 'Health & Savings Across All 4 Systems',
          columns: ['System', 'Score', 'Status', 'Monthly Savings', 'What Is Happening Now'],
          rows: overview.cross_agent_matrix.map((row) => [
            row.agent_name,
            `${row.health_score}/100`,
            row.status,
            `₹${row.monthly_savings_usd.toLocaleString('en-IN')}`,
            row.summary,
          ]),
        },
        {
          title: 'Building Comparison',
          columns: ['Building', 'Score', 'Spent / Budget', 'Monthly Savings', 'Power / Repairs / Rooms', 'Unused Vendor Spend'],
          rows: overview.building_benchmarks.map((b) => [
            b.facility_name,
            `${b.health_score}/100`,
            `₹${b.actual_spend_usd.toLocaleString('en-IN')} / ₹${b.monthly_budget_usd.toLocaleString('en-IN')}`,
            `₹${b.monthly_savings_usd.toLocaleString('en-IN')}`,
            `${b.efficiency_score_pct}% / ${b.maintenance_score} / ${b.occupancy_rate_pct}%`,
            `₹${b.reclaimable_vendor_usd.toLocaleString('en-IN')}`,
          ]),
        },
        {
          title: 'Linked Issues & Quick Fixes',
          columns: ['Systems', 'Building', 'Issue Found', 'Est. Savings', 'Suggested Fix'],
          rows: analytics.cross_agent_correlations
            .filter((c) => matchesZone(`${c.title} ${c.description}`))
            .map((c) => [
              c.source_agents.join(' → '),
              friendlyFacName(c.facility_id),
              `${c.title} (${c.severity})`,
              `₹${c.estimated_monthly_impact_usd.toLocaleString('en-IN')}/mo`,
              c.recommended_playbook,
            ]),
        },
        {
          title: 'Top Saving Plans & Vendor Checks',
          columns: ['ID', 'Building', 'Plan / Vendor', 'Monthly Savings', 'Status / Plan'],
          rows: [
            ...overview.recommendations
              .filter((r) => matchesZone(`${r.title} ${r.target_asset_or_zone}`))
              .slice(0, 5)
              .map((r) => [
                r.rec_id,
                friendlyFacName(r.facility_id),
                `${r.title} (${r.source_agent})`,
                `₹${r.monthly_savings_usd.toLocaleString('en-IN')}/mo`,
                `${r.status} · pays back in ${r.payback_months} mo`,
              ]),
            ...overview.vendor_contracts
              .filter((v) => matchesZone(`${v.vendor_name} ${v.service_domain}`))
              .slice(0, 4)
              .map((v) => [
                v.vendor_id,
                friendlyFacName(v.facility_id),
                `${v.vendor_name} (${v.utilization_pct}% used)`,
                `₹${v.reclaimable_usd.toLocaleString('en-IN')}/mo`,
                `${v.action_tag} (Service ${v.sla_score_pct}%)`,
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
            `${r.title} (${friendlyFacName(r.facility_id)}) — apply to save ₹${r.monthly_savings_usd.toLocaleString('en-IN')}/mo (₹${r.annual_savings_usd.toLocaleString('en-IN')}/yr, pays back in ${r.payback_months} mo).`
        ),
      ...underusedVendors
        .slice(0, 2)
        .map(
          (v) =>
            `Review ${v.vendor_name} (${friendlyFacName(v.facility_id)}, ${v.utilization_pct}% used) — save ₹${v.reclaimable_usd.toLocaleString('en-IN')}/mo in unused contract fees.`
        ),
    ].slice(0, 3);

    if (recommendations.length === 0) {
      recommendations.push(
        `Keep current money-saving settings active across ${scopeName} (₹${overview.kpis.total_monthly_savings_usd.toLocaleString('en-IN')}/mo saved).`
      );
    }

    return {
      reportType: input.reportType,
      title: 'Money Saved & Budget Report',
      subtitle:
        'Monthly spending vs. budget, money saved across systems, and vendor contract checks',
      targetDepartment: 'EXECUTIVE_COST',
      facilityId: scopeFacilityId,
      facilityName: scopeName,
      facilityLocation: scopeLocation,
      dateRange: input.dateRange,
      periodLabel,
      generatedAt,
      executiveSummary: `${scopeName} scored ${overview.kpis.composite_facility_health_score}/100 overall and cut running costs by ${overview.kpis.cost_reduction_pct.toFixed(1)}%, saving ₹${overview.kpis.total_monthly_savings_usd.toLocaleString('en-IN')}/mo (₹${overview.kpis.annualized_savings_usd.toLocaleString('en-IN')}/yr) on a ₹${overview.kpis.total_monthly_budget_usd.toLocaleString('en-IN')} monthly budget (${overview.kpis.budget_variance_pct}% difference · ${overview.kpis.budget_compliance_status}). Overall return reached ${overview.kpis.cross_agent_roi_pct}% with ₹${overview.kpis.peak_tariff_avoided_usd.toLocaleString('en-IN')}/mo saved on peak power fees and ₹${overview.kpis.reclaimable_vendor_usd.toLocaleString('en-IN')}/mo available from unused vendor fees.${zoneClause}`,
      kpis: [
        {
          label: 'Monthly & Yearly Savings',
          value: `₹${overview.kpis.total_monthly_savings_usd.toLocaleString('en-IN')}/mo`,
          delta: `₹${overview.kpis.annualized_savings_usd.toLocaleString('en-IN')}/yr (${overview.kpis.cost_reduction_pct}% lower)`,
          tone: 'emerald',
        },
        {
          label: 'Monthly Budget vs. Expected Spend',
          value: `₹${overview.kpis.total_projected_eom_usd.toLocaleString('en-IN')} / ₹${overview.kpis.total_monthly_budget_usd.toLocaleString('en-IN')}`,
          delta: `${overview.kpis.budget_variance_pct}% difference · ${overview.kpis.budget_compliance_status}`,
          tone: overview.kpis.budget_variance_pct <= 0 ? 'emerald' : 'amber',
        },
        {
          label: 'Overall Return & Peak Fees Saved',
          value: `${overview.kpis.cross_agent_roi_pct}% (${roi.roi_summary.net_roi_pct}% Clear)`,
          delta: `₹${overview.kpis.peak_tariff_avoided_usd.toLocaleString('en-IN')} peak power fees saved · ${roi.roi_summary.avg_payback_months} mo payback`,
          tone: 'blue',
        },
        {
          label: 'Unused Vendor Spend & Score',
          value: `₹${overview.kpis.reclaimable_vendor_usd.toLocaleString('en-IN')}/mo · ${overview.kpis.composite_facility_health_score}/100`,
          delta: `₹${roi.roi_summary.pending_potential_usd.toLocaleString('en-IN')}/mo more savings ready`,
          tone: 'amber',
        },
      ],
      tables: [
        {
          title: 'Monthly Budget & Savings by Area',
          columns: ['Building / Category', 'Monthly Budget', 'Spent So Far', 'Expected Month-End', 'Money Saved'],
          rows: overview.opex_ledger
            .filter((row) => matchesZone(`${row.category} ${row.facility_id}`))
            .map((row) => [
              isAllScope ? `${friendlyFacName(row.facility_id)} · ${row.category}` : row.category,
              `₹${row.monthly_budget_usd.toLocaleString('en-IN')}`,
              `₹${row.actual_spend_usd.toLocaleString('en-IN')}`,
              `₹${row.projected_eom_usd.toLocaleString('en-IN')}`,
              `₹${row.ai_savings_usd.toLocaleString('en-IN')}`,
            ]),
        },
        {
          title: 'Money-Saving Plans Across All Systems',
          columns: ['Plan ID', 'Idea', 'System / Building', 'Monthly Savings', 'Payback & Status'],
          rows: overview.recommendations
            .filter((r) => matchesZone(`${r.title} ${r.target_asset_or_zone}`))
            .map((r) => [
              r.rec_id,
              r.title,
              `${r.source_agent === 'M1' ? 'Energy Intelligence & Monitoring' : r.source_agent === 'M2' ? 'Predictive Maintenance System' : r.source_agent === 'M3' ? 'Occupancy & Security Intelligence' : 'Cost Optimization & Enterprise Deployment'} · ${friendlyFacName(r.facility_id)}`,
              `₹${r.monthly_savings_usd.toLocaleString('en-IN')}/mo (₹${r.annual_savings_usd.toLocaleString('en-IN')}/yr)`,
              `${r.payback_months} mo · ${r.status}`,
            ]),
        },
        {
          title: 'Vendor Contracts & Usage Check',
          columns: ['Vendor', 'Service', 'Monthly Fee', 'Used / Service', 'Can Save & Plan'],
          rows: overview.vendor_contracts
            .filter((v) => matchesZone(`${v.vendor_name} ${v.service_domain}`))
            .map((v) => [
              isAllScope ? `${v.vendor_name} (${friendlyFacName(v.facility_id)})` : v.vendor_name,
              v.service_domain,
              `₹${v.monthly_retainer_usd.toLocaleString('en-IN')}/mo`,
              `${v.utilization_pct}% used · ${v.sla_score_pct}% score`,
              `₹${v.reclaimable_usd.toLocaleString('en-IN')}/mo · ${v.action_tag}`,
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
    // PDFKit Helvetica (WinAnsi) lacks the Unicode ₹ glyph; render Rs. cleanly in exported PDFs
    const pdfSafe = (text: string): string => (text ?? '').replace(/₹\s*/g, 'Rs. ');

    // Header Banner
    doc.rect(0, 0, doc.page.width, 86).fill('#1E40AF');
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(17)
      .text(pdfSafe(report.title), 44, 22, { width: contentW });
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor('#DBEAFE')
      .text(pdfSafe(`${report.subtitle}  |  ${report.facilityName}`), 44, 50, {
        width: contentW,
      });

    const zoneScopeText =
      report.selectedZones && report.selectedZones.length > 0
        ? report.selectedZones.join(', ')
        : 'All Building Areas';

    let y = 104;
    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(8.5)
      .text(
        pdfSafe(
          `Building: ${report.facilityName} (${report.facilityLocation})   •   Dates: ${report.periodLabel}   •   Areas: ${zoneScopeText}   •   Created: ${report.generatedAt.slice(0, 19).replace('T', ' ')} UTC`
        ),
        44,
        y,
        { width: contentW }
      );

    y = doc.y + 14;
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('Quick Summary', 44, y);
    y += 16;
    doc
      .fillColor('#334155')
      .font('Helvetica')
      .fontSize(9.5)
      .text(pdfSafe(report.executiveSummary), 44, y, { width: contentW, lineGap: 3.5 });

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
        .text(pdfSafe(kpi.label.toUpperCase()), bx + 10, by + 9, { width: colW - 20 });
      doc
        .fillColor('#0F172A')
        .font('Helvetica-Bold')
        .fontSize(11.5)
        .text(pdfSafe(kpi.value), bx + 10, by + 22, { width: colW - 20 });
      if (kpi.delta) {
        doc
          .fillColor('#047857')
          .font('Helvetica')
          .fontSize(7.5)
          .text(pdfSafe(kpi.delta), bx + 10, by + 39, { width: colW - 20, ellipsis: true });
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
        .text(pdfSafe(tbl.title), 44, y);
      y += 16;

      if (tbl.rows.length === 0) {
        doc
          .fillColor('#64748B')
          .font('Helvetica')
          .fontSize(8.5)
          .text('No items matched the selected areas for this time period.', 44, y);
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
            .text(pdfSafe(col), 49 + cIdx * cellW, y + 7, { width: cellW - 10, ellipsis: true });
        });
        y += 22;
      };

      drawTableHeader();

      // Table Rows with automatic wrapping height and repeated header on page breaks
      tbl.rows.forEach((rowVals, rIdx) => {
        doc.font('Helvetica').fontSize(8);
        const rowHeights = rowVals.map((val) =>
          doc.heightOfString(pdfSafe(val || '—'), { width: cellW - 10, lineGap: 1.5 })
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
            .text(pdfSafe(val || '—'), 49 + cIdx * cellW, y + 6, {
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
      .text('Suggested Next Steps', 44, y);
    y += 16;

    report.recommendations.forEach((rec, index) => {
      const safeRec = pdfSafe(rec);
      doc.font('Helvetica').fontSize(9.2);
      const itemH = doc.heightOfString(safeRec, { width: contentW - 22, lineGap: 2.5 });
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
        .text(safeRec, 62, y, { width: contentW - 22, lineGap: 2.5 });
      y = doc.y + 7;
    });

    doc.end();
  });
}

export async function generateDocxBuffer(report: CompiledReportData): Promise<Buffer> {
  const zoneLabel =
    report.selectedZones && report.selectedZones.length > 0
      ? report.selectedZones.join(', ')
      : 'All Building Areas';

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
        new TextRun({ text: 'Building: ', bold: true }),
        new TextRun(`${report.facilityName} — ${report.facilityLocation}   |   `),
        new TextRun({ text: 'Dates: ', bold: true }),
        new TextRun(`${report.periodLabel}   |   `),
        new TextRun({ text: 'Areas: ', bold: true }),
        new TextRun(zoneLabel),
      ],
      spacing: { after: 200 },
    }),
    new Paragraph({
      text: 'Quick Summary',
      heading: HeadingLevel.HEADING_2,
      spacing: { after: 80 },
    }),
    new Paragraph({
      text: report.executiveSummary,
      spacing: { after: 200 },
    }),
    new Paragraph({
      text: 'Key Numbers',
      heading: HeadingLevel.HEADING_2,
      spacing: { after: 80 },
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: ['Item', 'Value', 'Details'].map(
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
            text: 'No items matched the selected areas for this time period.',
            spacing: { after: 120 },
          })
    );
  }

  children.push(
    new Paragraph({
      text: 'Suggested Next Steps',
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
          text: `Building Operations Report · ${report.generatedAt}`,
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
      : 'All Building Areas';
  const lines: string[] = [
    `# ${report.title}`,
    `_${report.subtitle}_`,
    '',
    `- **Building:** ${report.facilityName} — ${report.facilityLocation}`,
    `- **Dates:** ${report.periodLabel}`,
    `- **Areas:** ${zoneLabel}`,
    `- **Team:** \`${report.targetDepartment}\``,
    `- **Created On:** ${report.generatedAt}`,
    '',
    '## Quick Summary',
    report.executiveSummary,
    '',
    '## Key Numbers',
    '| Item | Value | Details |',
    '| :--- | :--- | :--- |',
    ...report.kpis.map((k) => `| ${k.label} | **${k.value}** | ${k.delta || '—'} |`),
    '',
  ];

  for (const tbl of report.tables) {
    lines.push(`## ${tbl.title}`);
    if (tbl.rows.length === 0) {
      lines.push('_No items matched the selected areas for this time period._');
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

  lines.push('## Suggested Next Steps');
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
