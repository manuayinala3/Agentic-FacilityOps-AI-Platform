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

export interface CompileReportInput {
  reportType: ReportType;
  facilityId: string;
  dateRange: DateRangePreset;
  customStart?: string;
  customEnd?: string;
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

  const prompt = `
Write a short Report Summary and 3 Suggested Next Steps for this building energy report.

Building: ${baseReport.facilityName} (${baseReport.facilityId})
Time Period: ${baseReport.periodLabel}

Main Numbers:
${kpiText}

System Details & Alerts:
${tableText}
`.trim();

  // Try gemini-4-argon first; if using a free API key, automatically fall back to free-tier models
  const candidateModels = ['gemini-4-argon', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite'];

  for (const model of candidateModels) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          ...(model === 'gemini-4-argon' || model === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
          systemInstruction:
            'You write building energy reports in simple, basic everyday English that anyone can understand. Never use complicated engineering jargon. Use the exact numbers from the prompt (MWh, kW, %, °C, kg CO2). Return strict JSON with executiveSummary (2 to 3 clear sentences) and recommendations (array of 3 short, practical tips).',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: {
                type: Type.STRING,
                description:
                  '2 to 3 simple, clear sentences in basic everyday English summarizing power used, cooling vs lights share, score, and carbon saved.',
              },
              recommendations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  '3 short, practical action tips in basic everyday English to save electricity and money.',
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
      // Try next fallback model (e.g. free-tier gemini-4-hydrogen)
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

export function compileReportData(input: CompileReportInput): CompiledReportData {
  const snap = getFacilityAgentSnapshot(input.facilityId);
  const { facility, energy, maintenance, occupancy, security, cost, alerts } = snap;
  const generatedAt = new Date().toISOString();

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
            'Lower Chiller #2 cooling power by 12% from 2 PM to 4 PM to save about ₹3,450 every day.',
            input.liveOverrides?.anomalyResolved
              ? 'Zone B cooling (VAV-B-04) has been lowered by 12% and is now running normally.'
              : 'Lower Zone B cooling (VAV-B-04) by 12% right away to fix the 2:30 PM power jump.',
            'Keep auto sun-light dimming and hallway motion dimming on to lower daytime electricity use.',
          ]
        : facility.facility_id === 'FAC-002'
        ? [
            'Keep Building B cooling scheduled smoothly between 2 PM and 4 PM to avoid afternoon peak charges.',
            'Raise cooling target temperature by 0.5°C in empty annex zones after 6 PM.',
            'Keep hallway motion dimming active to hold lighting power at 22% of total load.',
          ]
        : [
            'Keep Building C East Lab sun-light dimming active to save 16% on daytime lighting.',
            'Turn off non-essential lab bench plugs automatically after 7 PM.',
            'Monitor afternoon cooling peaks around 2 PM to keep Building C under 270 kW.',
          ];

    return {
      reportType: input.reportType,
      title: 'Energy & Power Report',
      subtitle: 'Simple summary of electricity use and carbon savings',
      targetDepartment: 'ENERGY',
      facilityId: facility.facility_id,
      facilityName: facility.name,
      facilityLocation: facility.location,
      dateRange: input.dateRange,
      periodLabel,
      generatedAt,
      executiveSummary: `Over the ${periodLabel}, ${facility.name} used ${totalMwh} MWh of electricity. Heating and cooling used ${hvacPct}% of all power, while lights used ${lightingPct}%. Overall, the building earned a score of ${effScore}/100 and cut carbon pollution by ${carbonPct.toFixed(1)}% (${carbonKg.toLocaleString()} kg of CO₂ saved).`,
      kpis: [
        { label: 'Total Power Used', value: `${totalMwh} MWh`, delta: '8.2% less than normal', tone: 'blue' },
        {
          label: 'Peak Power Today',
          value: `${peakKw} kW`,
          delta:
            facility.facility_id === 'FAC-001' && !input.liveOverrides?.anomalyResolved
              ? '2:30 PM High Alert'
              : 'Normal Peak',
          tone: 'slate',
        },
        { label: 'Cooling / Lights Share', value: `${hvacPct}% / ${lightingPct}%`, delta: 'Main Building Systems', tone: 'amber' },
        { label: 'Score & Carbon Saved', value: `${effScore}/100 · -${carbonPct}% CO₂`, delta: `${carbonKg} kg saved`, tone: 'emerald' },
      ],
      tables: [
        {
          title: 'Where Power Was Used',
          columns: ['Building System', 'Share (%)', 'Power Used', 'Current Setting'],
          rows: [
            ['Heating & Cooling (AC)', `${hvacPct}%`, `${Math.round(Number(totalMwh) * 1000 * (hvacPct / 100))} kWh`, `Target ${input.liveOverrides?.hvacSetpoint?.toFixed(1) ?? '22.5'}°C · High Efficiency`],
            ['Lights', `${lightingPct}%`, `${Math.round(Number(totalMwh) * 1000 * (lightingPct / 100))} kWh`, 'Auto Sun-Light Dimming On'],
            ['Computers & Plugs', `${equipPct}%`, `${Math.round(Number(totalMwh) * 1000 * (equipPct / 100))} kWh`, 'Nighttime Power Save'],
            ['Other Equipment', `${otherPct}%`, `${Math.round(Number(totalMwh) * 1000 * (otherPct / 100))} kWh`, 'Normal Standby'],
          ],
        },
        {
          title: 'Current Energy Alerts',
          columns: ['Alert ID', 'Area / Machine', 'Urgency', 'What Happened'],
          rows: alerts
            .filter((a) => String(a.department_type) === 'ENERGY')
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
    const counts = { Excellent: 0, Good: 0, Warning: 0, Critical: 0 };
    for (const row of maintenance) {
      const tier = String(row.health_tier) as keyof typeof counts;
      if (tier in counts) counts[tier] += 1;
    }
    const activeWos = maintenance.filter((m) => String(m.status) !== 'Healthy');

    return {
      reportType: input.reportType,
      title: 'Equipment Health & Repairs Report',
      subtitle: 'Condition check of building machines and open repair tickets',
      targetDepartment: 'MAINTENANCE',
      facilityId: facility.facility_id,
      facilityName: facility.name,
      facilityLocation: facility.location,
      dateRange: input.dateRange,
      periodLabel,
      generatedAt,
      executiveSummary: `Out of ${maintenance.length} main machines checked in ${facility.name}, ${counts.Critical} need urgent repair and ${counts.Warning} have warnings. The most urgent issue is the Chiller #2 fan motor (Ticket #WO-1089), which shows high vibration and should be checked within 18–36 hours.`,
      kpis: [
        { label: 'Machines Checked', value: `${maintenance.length} Main Units`, delta: 'Live Sensor Check', tone: 'blue' },
        { label: 'Condition Breakdown', value: `${counts.Excellent} Great · ${counts.Good} Good · ${counts.Warning} Warn · ${counts.Critical} Urgent`, delta: 'Health Summary', tone: 'amber' },
        { label: 'Needs Repair Soon', value: `${counts.Critical + counts.Warning} Units`, delta: 'Check Within 1–5 Days', tone: 'rose' },
        { label: 'Open Repair Tickets', value: `${activeWos.length} Open`, delta: 'WO-1089 Top Priority', tone: 'emerald' },
      ],
      tables: [
        {
          title: 'Machine Health & Open Repair Tickets',
          columns: ['ID', 'Machine Name', 'Condition', 'Problem Found', 'Ticket #', 'Fix By'],
          rows: maintenance.map((m) => [
            String(m.asset_id),
            String(m.asset_name),
            String(m.health_tier),
            String(m.issue_type),
            `${String(m.work_order_no)} (${String(m.severity)})`,
            String(m.maintenance_date),
          ]),
        },
      ],
      recommendations: [
        'Send a repair technician right away for Ticket #WO-1089 to check the Chiller #2 fan motor bearings.',
        'Check and unstick the Zone B cooling valve (VAV-B-04 / WO-1092) that is stuck 88% open.',
        'Schedule a routine cooling fan check (AST-PMP-04) within the next 7 days.',
      ],
    };
  }

  if (input.reportType === 'SECURITY_OCCUPANCY') {
    const totalOcc = occupancy.reduce((acc, o) => acc + Number(o.current_occupancy), 0);
    const totalCap = occupancy.reduce((acc, o) => acc + Number(o.capacity), 0);
    const totalVisitors = occupancy.reduce((acc, o) => acc + Number(o.active_visitors), 0);
    const occPct = totalCap ? Math.round((totalOcc / totalCap) * 100) : 0;

    return {
      reportType: input.reportType,
      title: 'People & Security Summary',
      subtitle: 'How busy each floor is, visitor counts, and door or camera alerts',
      targetDepartment: 'SECURITY',
      facilityId: facility.facility_id,
      facilityName: facility.name,
      facilityLocation: facility.location,
      dateRange: input.dateRange,
      periodLabel,
      generatedAt,
      executiveSummary: `${facility.name} currently has ${totalOcc} people inside (${occPct}% of ${totalCap} total seats) plus ${totalVisitors} signed-in visitors. Over the ${periodLabel}, door and camera checks logged ${security.length} security alerts, including two failed ID badge swipes at the Floor 2 mechanical room door.`,
      kpis: [
        { label: 'Building Fullness', value: `${occPct}% (${totalOcc}/${totalCap})`, delta: 'People Inside', tone: 'blue' },
        { label: 'Signed-In Visitors', value: `${totalVisitors} Visitors`, delta: 'Front Desk Check-In', tone: 'emerald' },
        { label: 'Security Alerts', value: `${security.length} Alerts`, delta: '1 Needs Review', tone: 'rose' },
        { label: 'Busiest Hours', value: '10:00 AM–3:30 PM', delta: 'Cooling Matches Crowd', tone: 'slate' },
      ],
      tables: [
        {
          title: 'People by Floor & Area',
          columns: ['Area', 'People / Total Seats', 'How Full', 'Visitors', 'Busiest Time'],
          rows: occupancy.map((o) => {
            const pct = Math.round((Number(o.current_occupancy) / Number(o.capacity || 1)) * 100);
            return [
              String(o.zone_name),
              `${o.current_occupancy} / ${o.capacity}`,
              `${pct}%`,
              String(o.active_visitors),
              String(o.peak_window),
            ];
          }),
        },
        {
          title: 'Recent Door & Camera Alerts',
          columns: ['Time', 'Location', 'What Happened', 'Camera / Door', 'Urgency'],
          rows: security.map((s) => [
            String(s.occurred_at),
            String(s.zone_name),
            String(s.event_type),
            String(s.camera_or_badge),
            String(s.severity),
          ]),
        },
      ],
      recommendations: [
        'Check Camera 07 video from the Floor 2 mechanical door and remove any expired contractor badges.',
        'Turn down Floor 3 conference room cooling after 3:00 PM when fewer than 40% of seats are used.',
        'Check the Loading Dock East Gate alert to confirm whether it was a scheduled delivery truck.',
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
    title: 'Monthly Money & Savings Summary',
    subtitle: 'Overall building score and total utility bill savings',
    targetDepartment: 'EXECUTIVE_COST',
    facilityId: facility.facility_id,
    facilityName: facility.name,
    facilityLocation: facility.location,
    dateRange: input.dateRange,
    periodLabel,
    generatedAt,
    executiveSummary: `${facility.name} has an overall Building Health Score of ${facility.health_score}/100 and cut utility bills by ${costReductionPct.toFixed(1)}% (saving $${monthlySavings.toLocaleString()} per month). Lowering cooling during expensive afternoon hours alone avoided $${tariffAvoided.toLocaleString()} in extra charges.`,
    kpis: [
      { label: 'Building Health Score', value: `${facility.health_score} / 100`, delta: 'Very Good Rating', tone: 'emerald' },
      { label: 'Utility Bill Cut', value: `${costReductionPct.toFixed(1)}%`, delta: 'Lower Than Before', tone: 'blue' },
      { label: 'Monthly Savings', value: `$${monthlySavings.toLocaleString()}`, delta: `$${(monthlySavings * 12).toLocaleString()} per year`, tone: 'emerald' },
      { label: 'Return on Savings', value: `${roiPct}%`, delta: `$${tariffAvoided.toLocaleString()} Peak Saved`, tone: 'amber' },
    ],
    tables: [
      {
        title: 'Where Your Savings Come From',
        columns: ['Saving Area', 'Managed By', 'Monthly Savings', 'Status'],
        rows: [
          ['Lowering Afternoon Chiller Power', 'Cooling & Energy', `$${tariffAvoided.toLocaleString()}`, 'Active (Chiller #2)'],
          ['Auto Sun-Light & Empty Room Dimming', 'Smart Lighting', '$1,420', 'Active (Floors 1–3)'],
          ['Early Motor Wear Detection', 'Repair Team', '$980', 'Ticket #WO-1089 Sent'],
          ['Nighttime Equipment Power-Off', 'Building Timers', '$414', 'Active'],
        ],
      },
    ],
    recommendations: [
      String(
        cost?.ai_optimization_summary ??
          'Use the same afternoon cooling schedule across North Campus Annex to save even more.'
      ),
      'Approve the repair for Ticket #WO-1089 (Chiller #2 fan motor) right away to protect $980/month in repair savings.',
      'Fix the Zone B cooling valve (VAV-B-04) to raise the Building Health Score above 92/100.',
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

    // Header Banner
    doc.rect(0, 0, doc.page.width, 84).fill('#2563EB');
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(17)
      .text(report.title, 44, 24, { width: doc.page.width - 88 });
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor('#DBEAFE')
      .text(`${report.subtitle}  |  ${report.facilityId} · ${report.facilityName}`, 44, 52);

    let y = 104;
    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(9)
      .text(
        `Scope: ${report.facilityName} (${report.facilityLocation})   •   Period: ${report.periodLabel}   •   Generated: ${report.generatedAt.slice(0, 19).replace('T', ' ')} UTC`,
        44,
        y
      );

    y += 22;
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('Report Summary', 44, y);
    y += 16;
    doc
      .fillColor('#334155')
      .font('Helvetica')
      .fontSize(9.5)
      .text(report.executiveSummary, 44, y, { width: doc.page.width - 88, lineGap: 3 });

    y = doc.y + 18;

    // KPI Cards Row
    const colW = (doc.page.width - 88 - 18) / 2;
    report.kpis.forEach((kpi, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = 44 + col * (colW + 18);
      const by = y + row * 56;
      doc.roundedRect(bx, by, colW, 48, 6).fillAndStroke('#F8FAFC', '#E2E8F0');
      doc
        .fillColor('#64748B')
        .font('Helvetica-Bold')
        .fontSize(8)
        .text(kpi.label.toUpperCase(), bx + 10, by + 9, { width: colW - 20 });
      doc
        .fillColor('#0F172A')
        .font('Helvetica-Bold')
        .fontSize(12)
        .text(kpi.value, bx + 10, by + 22, { width: colW - 20 });
    });

    y += Math.ceil(report.kpis.length / 2) * 56 + 14;

    // Tables
    for (const tbl of report.tables) {
      if (y > doc.page.height - 150) {
        doc.addPage();
        y = 48;
      }
      doc
        .fillColor('#0F172A')
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(tbl.title, 44, y);
      y += 16;

      const tableW = doc.page.width - 88;
      const cellW = tableW / tbl.columns.length;

      // Table Header
      doc.rect(44, y, tableW, 22).fill('#EFF6FF');
      tbl.columns.forEach((col, cIdx) => {
        doc
          .fillColor('#1E3A8A')
          .font('Helvetica-Bold')
          .fontSize(8)
          .text(col, 48 + cIdx * cellW, y + 7, { width: cellW - 8, ellipsis: true });
      });
      y += 22;

      // Table Rows
      tbl.rows.forEach((rowVals, rIdx) => {
        if (y > doc.page.height - 70) {
          doc.addPage();
          y = 48;
        }
        const bg = rIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
        doc.rect(44, y, tableW, 24).fillAndStroke(bg, '#E2E8F0');
        rowVals.forEach((val, cIdx) => {
          doc
            .fillColor('#1E293B')
            .font('Helvetica')
            .fontSize(8)
            .text(val, 48 + cIdx * cellW, y + 6, { width: cellW - 8, height: 14, ellipsis: true });
        });
        y += 24;
      });
      y += 14;
    }

    // Recommendations
    if (y > doc.page.height - 120) {
      doc.addPage();
      y = 48;
    }
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('Suggested Next Steps', 44, y);
    y += 16;

    for (const rec of report.recommendations) {
      doc
        .fillColor('#10B981')
        .font('Helvetica-Bold')
        .fontSize(10)
        .text('•', 46, y);
      doc
        .fillColor('#334155')
        .font('Helvetica')
        .fontSize(9.5)
        .text(rec, 60, y, { width: doc.page.width - 104, lineGap: 2 });
      y = doc.y + 6;
    }

    doc.end();
  });
}

export async function generateDocxBuffer(report: CompiledReportData): Promise<Buffer> {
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
        new TextRun(`${report.facilityName} (${report.facilityId}) — ${report.facilityLocation}   |   `),
        new TextRun({ text: 'Time Period: ', bold: true }),
        new TextRun(report.periodLabel),
      ],
      spacing: { after: 200 },
    }),
    new Paragraph({
      text: 'Report Summary',
      heading: HeadingLevel.HEADING_2,
      spacing: { after: 80 },
    }),
    new Paragraph({
      text: report.executiveSummary,
      spacing: { after: 200 },
    }),
    new Paragraph({
      text: 'Main Numbers',
      heading: HeadingLevel.HEADING_2,
      spacing: { after: 80 },
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: ['Item', 'Amount / Score', 'Notes'].map(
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
      new Table({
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
          text: `Building Energy & Operations Report · ${report.generatedAt}`,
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
  const lines: string[] = [
    `# ${report.title}`,
    `_${report.subtitle}_`,
    '',
    `- **Building:** ${report.facilityName} (\`${report.facilityId}\`) — ${report.facilityLocation}`,
    `- **Time Period:** ${report.periodLabel}`,
    `- **Department:** \`${report.targetDepartment}\``,
    `- **Created On:** ${report.generatedAt}`,
    '',
    '## Report Summary',
    report.executiveSummary,
    '',
    '## Main Numbers',
    '| Item | Amount / Score | Notes |',
    '| :--- | :--- | :--- |',
    ...report.kpis.map((k) => `| ${k.label} | **${k.value}** | ${k.delta || '—'} |`),
    '',
  ];

  for (const tbl of report.tables) {
    lines.push(`## ${tbl.title}`);
    lines.push(`| ${tbl.columns.join(' | ')} |`);
    lines.push(`| ${tbl.columns.map(() => ':---').join(' | ')} |`);
    for (const r of tbl.rows) {
      lines.push(`| ${r.join(' | ')} |`);
    }
    lines.push('');
  }

  lines.push('## Suggested Next Steps');
  for (const rec of report.recommendations) {
    lines.push(`- ${rec}`);
  }
  lines.push('');

  return lines.join('\n');
}
