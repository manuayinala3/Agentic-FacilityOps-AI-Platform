import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import type {
  AiOptimizationSuggestion,
  LangGraphTraceStep,
  TelemetrySnapshotPayload,
} from '../types/facility';
import {
  getMaintenanceKpis,
  listMaintenanceAssets,
  listWorkOrders,
} from './maintenanceEngine.ts';
import { getOccupancySecurityOverview } from './occupancySecurityEngine.ts';

const FacilityGraphAnnotation = Annotation.Root({
  question: Annotation<string>({
    reducer: (_left, right) => right,
    default: () => '',
  }),
  history: Annotation<{ role: 'user' | 'assistant'; content: string }[]>({
    reducer: (_left, right) => right,
    default: () => [],
  }),
  snapshot: Annotation<TelemetrySnapshotPayload>({
    reducer: (_left, right) => right,
  }),
  mode: Annotation<'M1' | 'M2' | 'M3'>({
    reducer: (_left, right) => right,
    default: () => 'M1',
  }),
  scopeLabel: Annotation<string>({
    reducer: (_left, right) => right,
    default: () => 'Building A',
  }),
  rankedConsumersSummary: Annotation<string>({
    reducer: (_left, right) => right,
    default: () => '',
  }),
  activeAnomaliesSummary: Annotation<string>({
    reducer: (_left, right) => right,
    default: () => '',
  }),
  answer: Annotation<string>({
    reducer: (_left, right) => right,
    default: () => '',
  }),
  suggestions: Annotation<AiOptimizationSuggestion[]>({
    reducer: (_left, right) => right,
    default: () => [],
  }),
  trace: Annotation<LangGraphTraceStep[]>({
    reducer: (left, right) => left.concat(right),
    default: () => [],
  }),
});

type FacilityGraphState = typeof FacilityGraphAnnotation.State;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function formatGeminiError(raw: string): string {
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('not configured')) {
    return 'Gemini API key is missing or invalid. Please check GEMINI_API_KEY in Settings > Secrets.';
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return 'Gemini API rate limit reached (429). Please wait a moment or check quota in Settings > Secrets.';
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return 'Gemini AI is experiencing temporary high demand (503). Please retry in a few seconds.';
  }
  if (raw.includes('timed out')) {
    return 'Gemini AI took too long to respond. Please try a shorter question or retry in a moment.';
  }
  return raw;
}

async function withGeminiFallback<T>(
  fn: (model: string) => Promise<T>,
  models: string[] = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']
): Promise<{ result: T; modelUsed: string }> {
  let lastMsg = 'Unable to reach Gemini AI.';
  for (const model of models) {
    const maxAttempts = model === 'gemini-4-hydrogen' ? 2 : 1;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const result = await withTimeout(fn(model), 35_000, model);
        return { result, modelUsed: model };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        lastMsg = msg;
        console.warn(`[FacilityAgentGraph] ${model} attempt ${attempt + 1} failed:`, msg);
        const isAuthOrConfig =
          msg.includes('API_KEY_INVALID') ||
          msg.includes('PERMISSION_DENIED') ||
          msg.includes('not configured');
        if (isAuthOrConfig) {
          throw new Error(formatGeminiError(msg));
        }
        const isTransient503 = msg.includes('503') || msg.includes('UNAVAILABLE');
        if (isTransient503 && attempt + 1 < maxAttempts) {
          await new Promise((r) => setTimeout(r, 800));
          continue;
        }
        break;
      }
    }
  }
  throw new Error(formatGeminiError(lastMsg));
}

function classifyVibrationZoneLabel(vib: number): string {
  if (vib <= 1.8) return 'Zone A (Good)';
  if (vib <= 4.5) return 'Zone B (Acceptable)';
  if (vib <= 7.1) return 'Zone C (Warning)';
  return 'Zone D (Critical)';
}

async function collectTelemetryNode(state: FacilityGraphState) {
  const started = Date.now();
  const { snapshot } = state;

  const isOccupancySecurityMode =
    snapshot.mode === 'M3' ||
    /\b(occupancy|visitor|badge|tailgate|cctv|unauthorized|access control|overcrowd|space utilization|meeting room|parking area)\b/i.test(
      state.question
    );

  if (isOccupancySecurityMode) {
    const scope = (snapshot.facilityScope || snapshot.activeSiteId || 'ALL').toUpperCase();
    const normalizedScope =
      scope === 'ALL' || scope === 'FAC-001' || scope === 'FAC-002' || scope === 'FAC-003'
        ? scope
        : 'ALL';
    const scopeLabel =
      normalizedScope === 'ALL'
        ? 'All Buildings (Building A, Building B & Building C)'
        : normalizedScope === 'FAC-001'
        ? 'Building A (FAC-001)'
        : normalizedScope === 'FAC-002'
        ? 'Building B (FAC-002)'
        : 'Building C (FAC-003)';

    const m3 = getOccupancySecurityOverview(normalizedScope);
    const consumerLines = [
      `Occupancy & Security Scope: ${scopeLabel}`,
      `Live KPIs: Occupancy Rate ${m3.kpis.occupancy_rate_pct}% (${m3.kpis.total_occupancy}/${m3.kpis.total_capacity} people) | Active Visitors: ${m3.kpis.active_visitors} | Overcrowded Zones: ${m3.kpis.overcrowded_zones_count} | Forecast Accuracy: ${m3.benchmark.accuracy_pct}% (Target >= 80%, MAE ${m3.benchmark.mae_people} people)`,
      '',
      'Zone Category Distribution:',
      ...m3.category_distribution.map(
        (c) =>
          `- ${c.category}: ${c.utilization_pct}% full (${c.current_occupancy}/${c.capacity} seats, ${c.active_visitors} visitors)`
      ),
      '',
      'Monitored Building Zones:',
      ...m3.zones.slice(0, 8).map(
        (z) =>
          `- ${z.zone_name} (${z.facility_id}, ${z.category}): ${z.utilization_pct}% (${z.current_occupancy}/${z.capacity}), Status=${z.status}, Peak=${z.peak_window}, Door=${z.door_status}, HVAC=${z.hvac_sync_status}`
      ),
    ].join('\n');

    const openEvents = m3.security_events.filter((e) => e.status !== 'Resolved');
    const flaggedVisitors = m3.visitors.filter((v) => v.status === 'Flagged');
    const triggeredRules = m3.security_rules.filter((r) => r.status === 'Triggered');
    const anomalyLines = [
      'Security Alerts & Incident Queue:',
      ...(openEvents.length > 0
        ? openEvents.slice(0, 6).map(
            (e) =>
              `- [${e.severity} · ${e.status}${e.rule_code ? ` · ${e.rule_code}` : ''}] ${e.event_type} at ${e.zone_name} (${e.facility_id}, ${e.camera_or_badge}): ${e.details}`
          )
        : ['- No open security alerts right now.']),
      '',
      'Backend Security Rules Engine Predictions (R1-R10):',
      ...(triggeredRules.length > 0
        ? triggeredRules.map(
            (r) =>
              `- [${r.rule_code} · ${r.severity}] ${r.rule_name}: ${r.matches_count} match(es) (${r.trigger_condition})`
          )
        : ['- All 10 security rules armed with zero active triggers.']),
      '',
      'Flagged or Escorted Visitors:',
      ...(flaggedVisitors.length > 0
        ? flaggedVisitors.map(
            (v) => `- ${v.visitor_name} (${v.company}, Badge ${v.badge_id}) at ${v.assigned_zone} [${v.status}]`
          )
        : ['- No flagged visitors currently on site.']),
    ].join('\n');

    const durationMs = Math.max(4, Date.now() - started);
    return {
      mode: 'M3' as const,
      scopeLabel,
      rankedConsumersSummary: consumerLines,
      activeAnomaliesSummary: anomalyLines,
      trace: [
        {
          nodeId: 'collectTelemetry',
          label: 'Occupancy & Security Collector',
          durationMs,
          summary: `Loaded ${m3.zones.length} zone(s), ${openEvents.length} open security alert(s) & ${m3.benchmark.accuracy_pct}% forecast benchmark`,
        },
      ],
    };
  }

  const isMaintenanceMode =
    snapshot.mode === 'M2' ||
    /\b(vibration|iso\s*10816|bearing|rul|work order|wo-|chiller-\d|ahu-\d|pump-\d|maintenance ticket|health score)\b/i.test(
      state.question
    );

  if (isMaintenanceMode) {
    const scope = (snapshot.facilityScope || snapshot.activeSiteId || 'ALL').toUpperCase();
    const normalizedScope =
      scope === 'ALL' || scope === 'FAC-001' || scope === 'FAC-002' || scope === 'FAC-003'
        ? scope
        : 'ALL';

    const scopeLabel =
      normalizedScope === 'ALL'
        ? 'All Buildings (Building A, Building B & Building C)'
        : normalizedScope === 'FAC-001'
        ? 'Building A (FAC-001)'
        : normalizedScope === 'FAC-002'
        ? 'Building B (FAC-002)'
        : 'Building C (FAC-003)';

    const kpis = getMaintenanceKpis(normalizedScope);
    const assets = listMaintenanceAssets(normalizedScope);
    const workOrders = listWorkOrders(normalizedScope);
    const activeWos = workOrders.filter((w) => w.status !== 'Resolved');

    const sortedAssets = [...assets].sort((a, b) => a.health_score - b.health_score);
    const avgScore =
      assets.length > 0
        ? Math.round(assets.reduce((acc, a) => acc + a.health_score, 0) / assets.length)
        : 100;

    const consumerLines = [
      `Maintenance Fleet Scope: ${scopeLabel}`,
      `Fleet Summary: ${kpis.assets_monitored} assets monitored | Average Health Score: ${avgScore}/100 | Excellent: ${kpis.health_distribution.excellent_count}, Good: ${kpis.health_distribution.good_count}, Warning: ${kpis.health_distribution.warning_count}, Critical: ${kpis.health_distribution.critical_count}`,
      `Predicted Failures (<=7d): ${kpis.predicted_failures} | Active Work Orders: ${activeWos.length} (Total ${kpis.total_tickets}) | Downtime Reduction: ${kpis.downtime_reduction_pct}% (${kpis.total_downtime_avoided_hours}h avoided) | Est. Monthly Savings: ₹${kpis.estimated_monthly_savings_inr.toLocaleString('en-IN')}`,
      '',
      'Top Highest-Risk Monitored Equipment (Lowest Health First):',
      ...sortedAssets.slice(0, 6).map(
        (a) =>
          `- ${a.asset_id} ${a.name} (${a.facility_id}, ${a.location}): Health ${a.health_score}/100 [${a.health_tier}], Vib ${a.vibration_mm_s.toFixed(2)} mm/s (${classifyVibrationZoneLabel(a.vibration_mm_s)}), Temp ${a.temp_c.toFixed(1)}°C, Pressure ${a.pressure_psi.toFixed(1)} PSI, RUL ${a.predicted_failure_hours}h${a.active_work_order_no ? `, Ticket ${a.active_work_order_no}` : ''}`
      ),
    ].join('\n');

    const flaggedAssets = sortedAssets.filter(
      (a) => a.health_tier === 'Critical' || a.health_tier === 'Warning' || a.vibration_mm_s > 4.5
    );

    const anomalyLines = [
      'Flagged Equipment (Warning/Critical or High Vibration):',
      ...(flaggedAssets.length > 0
        ? flaggedAssets.slice(0, 6).map(
            (a) =>
              `- [${a.health_tier.toUpperCase()}] ${a.asset_id} ${a.name} (${a.facility_id}): ${a.health_score}/100, Vib ${a.vibration_mm_s.toFixed(2)} mm/s, Temp ${a.temp_c.toFixed(1)}°C, RUL ${a.predicted_failure_hours}h`
          )
        : ['- No Critical or Warning equipment anomalies currently detected.']),
      '',
      'Open & Scheduled Work Orders:',
      ...(activeWos.length > 0
        ? activeWos.slice(0, 6).map(
            (w) =>
              `- ${w.work_order_no} [${w.severity} · ${w.status}] ${w.asset_id} ${w.asset_name}: "${w.issue_type}" | Due ${w.maintenance_date} | ₹${(w.estimated_cost_inr || 0).toLocaleString('en-IN')} | Avoids ${w.downtime_avoided_hours}h`
          )
        : ['- No open work orders pending.']),
    ].join('\n');

    const durationMs = Math.max(4, Date.now() - started);
    return {
      mode: 'M2' as const,
      scopeLabel,
      rankedConsumersSummary: consumerLines,
      activeAnomaliesSummary: anomalyLines,
      trace: [
        {
          nodeId: 'collectTelemetry',
          label: 'Maintenance Telemetry Collector',
          durationMs,
          summary: `Loaded ${assets.length} asset(s) & ${activeWos.length} active work order(s) for ${scopeLabel}`,
        },
      ],
    };
  }

  // Energy Intelligence Mode (M1) — case-insensitive site matching with fallback
  const activeKey = (snapshot.facilityScope || snapshot.activeSiteId || '').toLowerCase();
  const matchedSites =
    activeKey === 'all'
      ? snapshot.sites
      : snapshot.sites.filter((s) => s.id.toLowerCase() === activeKey);
  const targetSites = matchedSites.length > 0 ? matchedSites : snapshot.sites;

  const sitesSorted = [...targetSites].sort((a, b) => b.livePowerKw - a.livePowerKw);
  const scopeLabel = sitesSorted[0]?.name || snapshot.activeSiteId || 'Building A';

  const allChillers = targetSites.flatMap((site) =>
    site.chillers
      .filter((c) => c.status === 'Running')
      .map((c) => ({
        campus: site.name,
        shortCode: site.shortCode,
        ...c,
      }))
  );
  allChillers.sort((a, b) => b.powerKw - a.powerKw);

  const topElecSensors = snapshot.sensors
    .filter((s) => s.subsystem === 'Electricity' || s.subsystem === 'HVAC')
    .sort((a, b) => b.value - a.value);

  const faultsAndThrottles = snapshot.sensors.filter(
    (s) => s.state === 'Fault Detected' || s.state === 'Load Throttling'
  );

  const toAmps480V = (kw: number) => Math.round((kw * 1000) / (1.732 * 480 * 0.92));

  const consumerLines = [
    `Active Building Scope: ${scopeLabel}${snapshot.activeZone ? ` · Area: ${snapshot.activeZone}` : ''}`,
    'Buildings ranked by live power draw & estimated 480V 3-phase current:',
    ...sitesSorted.map((s) => {
      const deltaPct = (((s.livePowerKw - s.basePowerKw) / (s.basePowerKw || 1)) * 100).toFixed(1);
      return `- ${s.name} (${s.shortCode}): Live ${s.livePowerKw} kW (~${toAmps480V(
        s.livePowerKw
      )} A @ 480V), Expected Baseline ${s.basePowerKw} kW (${
        Number(deltaPct) > 0 ? `+${deltaPct}%` : `${deltaPct}%`
      }), Occupancy ${s.occupancyPct}%, Outside ${s.outsideTempC}°C, Cooling Target ${s.setpoints.chilledWaterTempC}°C, Duct Pressure ${s.setpoints.staticDuctPressurePa} Pa, Daylight/Damper ${s.setpoints.economizerDamperPct}%, PeakReductionApplied=${s.setpoints.peakThrottleActive}`;
    }),
    '',
    'Cooling Systems & Chillers:',
    ...allChillers.slice(0, 5).map(
      (c) =>
        `- ${c.campus} ${c.tag} (${c.name}): ${c.powerKw} kW (~${toAmps480V(
          c.powerKw
        )} A), ${c.loadPct}% load, efficiency COP ${c.cop}`
    ),
    '',
    'Subsystem Meters & Breakdown:',
    ...topElecSensors.map(
      (s) =>
        `- ${s.register} (${s.name}): ${s.value} ${s.unit}, change ${s.deltaPct > 0 ? `+${s.deltaPct}%` : `${s.deltaPct}%`}, status=${s.state}${s.diagnosticNote ? ` — ${s.diagnosticNote}` : ''}`
    ),
  ].join('\n');

  const anomalyLines =
    faultsAndThrottles.length > 0
      ? faultsAndThrottles
          .map(
            (f) =>
              `- [${f.state}] ${f.register} ${f.name}: ${f.value} ${f.unit} (change ${f.deltaPct}%). ${
                f.diagnosticNote || ''
              }`
          )
          .join('\n')
      : 'No active high-power spikes or equipment faults right now.';

  const topSite = sitesSorted[0];
  const durationMs = Math.max(4, Date.now() - started);

  return {
    mode: 'M1' as const,
    scopeLabel,
    rankedConsumersSummary: consumerLines,
    activeAnomaliesSummary: anomalyLines,
    trace: [
      {
        nodeId: 'collectTelemetry',
        label: 'Energy Telemetry Collector',
        durationMs,
        summary: topSite
          ? `Loaded ${sitesSorted.length} site(s); ${topSite.name} at ${topSite.livePowerKw} kW · ${faultsAndThrottles.length} alert(s)`
          : 'Collected live meter telemetry',
      },
    ],
  };
}

async function analyzeAndRecommendNode(state: FacilityGraphState) {
  const started = Date.now();
  const ai = getGeminiClient();

  const recentTurns = state.history
    .slice(-4)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n');

  const isMaint = state.mode === 'M2';
  const isOccSec = state.mode === 'M3';

  const prompt = isOccSec
    ? `
Scope: ${state.scopeLabel}
Timestamp: ${state.snapshot.timestamp}

=== LIVE OCCUPANCY ANALYTICS & ZONE UTILIZATION ===
${state.rankedConsumersSummary}

=== SECURITY EVENTS, ACCESS ALERTS & VISITORS ===
${state.activeAnomaliesSummary}

${recentTurns ? `=== RECENT CHAT ===\n${recentTurns}\n` : ''}
Operations Question: "${state.question}"
`.trim()
    : isMaint
    ? `
Scope: ${state.scopeLabel}
Timestamp: ${state.snapshot.timestamp}

=== LIVE PREDICTIVE MAINTENANCE FLEET & TELEMETRY ===
${state.rankedConsumersSummary}

=== FLAGGED ASSETS & WORK ORDERS ===
${state.activeAnomaliesSummary}

${recentTurns ? `=== RECENT CHAT ===\n${recentTurns}\n` : ''}
Engineer Question: "${state.question}"
`.trim()
    : `
Scope: ${state.scopeLabel}${state.snapshot.activeZone ? ` · Selected Area: ${state.snapshot.activeZone}` : ''}
Snapshot Timestamp: ${state.snapshot.timestamp}

=== LIVE BUILDING ELECTRICITY & COOLING DATA ===
${state.rankedConsumersSummary}

=== ACTIVE ALERTS ===
${state.activeAnomaliesSummary}

=== PENDING SAVING TIPS ===
${state.snapshot.pendingAgentTitles.length ? state.snapshot.pendingAgentTitles.join('; ') : 'None'}

${recentTurns ? `=== RECENT CHAT ===\n${recentTurns}\n` : ''}
User Question: "${state.question}"
`.trim();

  const systemInstruction = isOccSec
    ? `You are the AI Occupancy & Security Assistant for ${state.scopeLabel}. Answer the user's question directly using the live occupancy percentages, seat counts, active visitors, 7-day forecast accuracy (%), security alerts, badge denials, and CCTV/door logs in the prompt. Write clear, practical bullet points under 170 words, and generate 2 to 3 actionable space optimization or security response suggestions with concise impact labels (e.g. "Frees ~24 seats · Cuts HVAC waste" or "Secures Floor 2 riser door"). Never invent badge IDs or room names not in the prompt.`
    : isMaint
    ? `You are the AI Maintenance Assistant for ${state.scopeLabel}. Answer the user's question directly using the live SQLite equipment health scores (/100), ISO 10816 vibration (mm/s), bearing temperatures (°C), pressure (PSI), remaining useful life (RUL hours), and work orders (WO-...) provided in the prompt. Write clear, practical, structured bullet points under 170 words, and generate 2 to 3 actionable maintenance recommendations with realistic downtime/cost impact labels (e.g., "Avoids ~18h downtime · Est. ₹24,000"). Never invent equipment IDs not present in the prompt and never claim you already dispatched a technician.`
    : `You are the AI Energy Assistant for ${state.scopeLabel}. Write in simple, clear everyday English without complicated engineering jargon. Answer directly using the exact kW, kWh, %, °C, and area names in the prompt. Keep the answer concise with readable bullet points under 170 words, and generate 2 to 3 practical electricity-saving suggestions with realistic kW and CO2 estimates. Never claim you already changed a building setting.`;

  const { result: response, modelUsed } = await withGeminiFallback((model) =>
    ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        ...(model === 'gemini-4-hydrogen'
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : {}),
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: {
              type: Type.STRING,
              description:
                'Direct, clear answer with bullet points under 170 words citing exact numbers from the live data.',
            },
            suggestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: {
                    type: Type.STRING,
                    description: 'Short action title under 10 words',
                  },
                  campus: {
                    type: Type.STRING,
                    description: 'Building or zone name',
                  },
                  equipmentTag: {
                    type: Type.STRING,
                    description: 'Equipment ID, asset name, or system name',
                  },
                  rationale: {
                    type: Type.STRING,
                    description: '1-2 short sentences explaining why this action helps',
                  },
                  estimatedSavingsKw: {
                    type: Type.NUMBER,
                    description: 'Estimated kW saved (0 if purely mechanical/maintenance)',
                  },
                  estimatedCarbonTco2Yr: {
                    type: Type.NUMBER,
                    description: 'Estimated annual tons CO2 saved (0 if purely mechanical)',
                  },
                  impactLabel: {
                    type: Type.STRING,
                    description:
                      'Short summary of expected benefit, e.g. "Saves ~28 kW · 18 tCO2/yr" or "Avoids 16h downtime · Est. ₹18,000"',
                  },
                  priority: {
                    type: Type.STRING,
                    description: 'High, Medium, or Low',
                  },
                },
                required: [
                  'title',
                  'campus',
                  'equipmentTag',
                  'rationale',
                  'estimatedSavingsKw',
                  'estimatedCarbonTco2Yr',
                  'impactLabel',
                  'priority',
                ],
              },
            },
          },
          required: ['answer', 'suggestions'],
        },
      },
    })
  );

  let parsed: {
    answer?: string;
    suggestions?: Omit<AiOptimizationSuggestion, 'id'>[];
  } = {};
  try {
    parsed = JSON.parse((response.text ?? '{}').trim());
  } catch {
    parsed = {
      answer:
        response.text?.trim() ||
        'Unable to parse diagnostic response at this time. Please retry your query.',
      suggestions: [],
    };
  }

  const answerText =
    typeof parsed.answer === 'string' && parsed.answer.trim()
      ? parsed.answer.trim()
      : 'Unable to synthesize a telemetry response at this time. Please retry your query.';

  const suggestions: AiOptimizationSuggestion[] = (
    Array.isArray(parsed.suggestions) ? parsed.suggestions : []
  )
    .slice(0, 3)
    .map((item, idx) => ({
      id: `sug-${Date.now()}-${idx}`,
      title: String(item.title || (isMaint ? 'Inspect Flagged Equipment' : 'Optimize Cooling Setpoint')),
      campus: String(item.campus || state.scopeLabel),
      equipmentTag: String(item.equipmentTag || (isMaint ? 'Asset Fleet' : 'HVAC')),
      rationale: String(item.rationale || ''),
      estimatedSavingsKw: Number(item.estimatedSavingsKw) || 0,
      estimatedCarbonTco2Yr: Number(item.estimatedCarbonTco2Yr) || 0,
      impactLabel: typeof item.impactLabel === 'string' && item.impactLabel.trim()
        ? item.impactLabel.trim()
        : undefined,
      priority:
        item.priority === 'High' || item.priority === 'Medium' || item.priority === 'Low'
          ? item.priority
          : 'Medium',
    }));

  const durationMs = Date.now() - started;

  return {
    answer: answerText,
    suggestions,
    trace: [
      {
        nodeId: 'analyzeAndRecommend',
        label: isOccSec
          ? 'Occupancy & Security AI Diagnostics'
          : isMaint
          ? 'Maintenance AI Diagnostics'
          : 'Energy AI Diagnostics',
        durationMs,
        summary: `Diagnosed ${state.scopeLabel} and synthesized ${suggestions.length} recommendation(s) via ${modelUsed}`,
      },
    ],
  };
}

const compiledWorkflow = new StateGraph(FacilityGraphAnnotation)
  .addNode('collectTelemetry', collectTelemetryNode)
  .addNode('analyzeAndRecommend', analyzeAndRecommendNode)
  .addEdge(START, 'collectTelemetry')
  .addEdge('collectTelemetry', 'analyzeAndRecommend')
  .addEdge('analyzeAndRecommend', END)
  .compile();

export async function runFacilityAnalystGraph(input: {
  question: string;
  history?: { role: 'user' | 'assistant'; content: string }[];
  snapshot: TelemetrySnapshotPayload;
}) {
  const result = await compiledWorkflow.invoke({
    question: input.question,
    history: input.history || [],
    snapshot: input.snapshot,
  });

  return {
    answer: result.answer,
    suggestions: result.suggestions,
    trace: result.trace,
  };
}
