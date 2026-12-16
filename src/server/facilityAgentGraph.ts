import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import type {
  AiAnswerMode,
  AiOptimizationSuggestion,
  LangGraphTraceStep,
} from '../types/facility';
import {
  getCostExecutiveOverview,
  getExecutiveAnalytics,
  getRoiReport,
  listCostRecommendations,
  listVendorContracts,
  normalizeM4FacilityScope,
  recordOrchestrationEvent,
} from './costExecutiveEngine.ts';
import {
  detectEnergyAnomalies,
  getEnergyRecommendations,
  getPortfolioBenchmark,
  getSummaryKpis,
} from './energyEngine.ts';
import {
  getMaintenanceKpis,
  getPredictiveHealthForecast,
  listMaintenanceAssets,
  listWorkOrders,
} from './maintenanceEngine.ts';
import { getOccupancySecurityOverview } from './occupancySecurityEngine.ts';
import type {
  BackendGraphMode,
  BackendTelemetrySnapshot,
  M4AgentCode,
  M4AnalyzeKpiContext,
  M4AnalyzeResponse,
  M4CostRecommendation,
  M4CrossAgentCorrelation,
  M4ExecutiveAnalyticsResponse,
  M4OrchestrateResponse,
  M4OverviewResponse,
  M4RoiReportResponse,
} from './m4Types.ts';

const VALID_AGENT_CODES: readonly M4AgentCode[] = ['M1', 'M2', 'M3', 'M4'];
const VALID_ANSWER_MODES: readonly AiAnswerMode[] = [
  'quick',
  'action_plan',
  'deep_compare',
  'executive',
];

export function normalizeAiAnswerMode(raw?: unknown): AiAnswerMode {
  if (typeof raw === 'string' && VALID_ANSWER_MODES.includes(raw as AiAnswerMode)) {
    return raw as AiAnswerMode;
  }
  return 'quick';
}

const FACILITY_LABELS: Record<string, string> = {
  ALL: 'All Buildings (Building A, Building B & Building C)',
  'FAC-001': 'Building A — Main Office',
  'FAC-002': 'Building B — North Annex',
  'FAC-003': 'Building C — East Lab',
};

const FACILITY_SHORT_LABELS: Record<string, string> = {
  ALL: 'All Buildings',
  'FAC-001': 'Building A',
  'FAC-002': 'Building B',
  'FAC-003': 'Building C',
};

const MILESTONE_HUMAN_LABELS: Record<BackendGraphMode, string> = {
  M1: 'Energy Intelligence & Monitoring',
  M2: 'Predictive Maintenance System',
  M3: 'Occupancy & Security Intelligence',
  M4: 'Cost Optimization & Enterprise Deployment',
};

function getScopeLabel(scope: string): string {
  return FACILITY_LABELS[scope] || scope;
}

function getShortBuildingLabel(scope: string): string {
  return FACILITY_SHORT_LABELS[scope] || scope;
}

function replaceBuildingCodes(text: string): string {
  return text
    .replace(/\bFAC-001\b/gi, 'Building A')
    .replace(/\bFAC-002\b/gi, 'Building B')
    .replace(/\bFAC-003\b/gi, 'Building C');
}

function normalizePointWiseFormatting(text: string): string {
  return text
    .replace(/([^\n])\s*-\s+(\*\*[^*]+\*\*)/g, '$1\n- $2')
    .replace(/([^\n])\s+(\d+\.)\s+(\*\*[^*]+\*\*)/g, '$1\n$2 $3')
    .trim();
}

function safeNormalizeScope(rawScope?: string): string {
  try {
    return normalizeM4FacilityScope(rawScope);
  } catch {
    return 'ALL';
  }
}

function getOptionalGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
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

const modelCooldownUntilMs = new Map<string, number>();

interface CachedAiResponse {
  answer: string;
  suggestions: AiOptimizationSuggestion[];
  modelUsed: string;
  expiresAt: number;
}
const aiResponseCache = new Map<string, CachedAiResponse>();
const AI_CACHE_TTL_MS = 120_000;

function parseRateLimitCooldownMs(rawMsg: string): number {
  const retryMatch = rawMsg.match(/"retryDelay"\s*:\s*"(\d+)s"/i);
  if (retryMatch) {
    const secs = Number(retryMatch[1]);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(6 * 3600_000, Math.max(60_000, secs * 1000));
    }
  }
  if (/PerDay|FreeTier|Daily/i.test(rawMsg)) {
    return 15 * 60_000;
  }
  return 60_000;
}

async function withGeminiFallback<T>(
  fn: (model: string) => Promise<T>,
  models: string[] = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']
): Promise<{ result: T; modelUsed: string }> {
  let lastMsg = 'Unable to reach Gemini AI.';
  const now = Date.now();

  for (const model of models) {
    const cooldownUntil = modelCooldownUntilMs.get(model) ?? 0;
    if (now < cooldownUntil) {
      continue;
    }

    const maxAttempts = 2;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const result = await withTimeout(fn(model), 35_000, model);
        return { result, modelUsed: model };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        lastMsg = msg;
        const isAuthOrConfig =
          msg.includes('API_KEY_INVALID') ||
          msg.includes('PERMISSION_DENIED') ||
          msg.includes('not configured');
        if (isAuthOrConfig) {
          throw new Error(formatGeminiError(msg));
        }

        const isRateLimit = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');
        if (isRateLimit) {
          const cooldownMs = parseRateLimitCooldownMs(msg);
          modelCooldownUntilMs.set(model, Date.now() + cooldownMs);
          console.info(
            `[FacilityAgentGraph] ${model} quota reached (429); cooling down for ${Math.round(
              cooldownMs / 1000
            )}s and switching to next fallback.`
          );
          break;
        }

        const isTransient503 = msg.includes('503') || msg.includes('UNAVAILABLE');
        if (isTransient503 && attempt + 1 < maxAttempts) {
          await new Promise((r) => setTimeout(r, 800));
          continue;
        }

        console.info(
          `[FacilityAgentGraph] ${model} unavailable (${formatGeminiError(msg)}); trying next fallback.`
        );
        break;
      }
    }
  }
  throw new Error(formatGeminiError(lastMsg));
}

function classifyVibrationZoneLabel(vib: number): string {
  if (vib <= 1.8) return 'Smooth';
  if (vib <= 4.5) return 'Normal';
  if (vib <= 7.1) return 'Watch';
  return 'Urgent';
}

// ============================================================================
// 1. Unified Cross-Module Facility AI Assistant Graph (LangGraph)
// ============================================================================

const FacilityGraphAnnotation = Annotation.Root({
  question: Annotation<string>({
    reducer: (_left, right) => right,
    default: () => '',
  }),
  history: Annotation<{ role: 'user' | 'assistant'; content: string }[]>({
    reducer: (_left, right) => right,
    default: () => [],
  }),
  answerMode: Annotation<AiAnswerMode>({
    reducer: (_left, right) => right,
    default: () => 'quick',
  }),
  snapshot: Annotation<BackendTelemetrySnapshot>({
    reducer: (_left, right) => right,
  }),
  routedDomains: Annotation<M4AgentCode[]>({
    reducer: (_left, right) => right,
    default: () => ['M1', 'M2', 'M3', 'M4'],
  }),
  queryIntent: Annotation<'greeting' | 'general' | 'facility'>({
    reducer: (_left, right) => right,
    default: () => 'facility',
  }),
  scopeLabel: Annotation<string>({
    reducer: (_left, right) => right,
    default: () => 'All Buildings (Building A, Building B & Building C)',
  }),
  normalizedScope: Annotation<string>({
    reducer: (_left, right) => right,
    default: () => 'ALL',
  }),
  m1Summary: Annotation<string>({
    reducer: (_left, right) => right,
    default: () => '',
  }),
  m2Summary: Annotation<string>({
    reducer: (_left, right) => right,
    default: () => '',
  }),
  m3Summary: Annotation<string>({
    reducer: (_left, right) => right,
    default: () => '',
  }),
  m4Summary: Annotation<string>({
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
  modelUsed: Annotation<string>({
    reducer: (_left, right) => right,
    default: () => 'connected-langgraph-offline',
  }),
  trace: Annotation<LangGraphTraceStep[]>({
    reducer: (left, right) => left.concat(right),
    default: () => [],
  }),
});

type FacilityGraphState = typeof FacilityGraphAnnotation.State;

function formatM4ContextSummaries(scope: string): {
  overview: M4OverviewResponse;
  analytics: M4ExecutiveAnalyticsResponse;
  roi: M4RoiReportResponse;
  consumerLines: string;
  anomalyLines: string;
} {
  const overview = getCostExecutiveOverview(scope);
  const analytics = getExecutiveAnalytics(scope);
  const roi = getRoiReport(scope);
  const scopeLabel = getScopeLabel(scope);

  const pendingRecs = overview.recommendations.filter((r) => r.status === 'Pending');
  const underusedVendors = overview.vendor_contracts.filter((v) => v.utilization_pct < 70);

  const consumerLines = [
    `Building Scope: ${scopeLabel}`,
    `Budget & Spending: Monthly Budget ₹${overview.kpis.total_monthly_budget_usd.toLocaleString('en-IN')} | Spent So Far ₹${overview.kpis.total_actual_spend_usd.toLocaleString('en-IN')} | Expected Month-End ₹${overview.kpis.total_projected_eom_usd.toLocaleString('en-IN')} (${overview.kpis.budget_variance_pct}% difference · ${overview.kpis.budget_compliance_status})`,
    `Money Saved & Return: ₹${overview.kpis.total_monthly_savings_usd.toLocaleString('en-IN')}/mo (₹${overview.kpis.annualized_savings_usd.toLocaleString('en-IN')}/yr) | Costs Down ${overview.kpis.cost_reduction_pct}% | Peak Power Saved ₹${overview.kpis.peak_tariff_avoided_usd.toLocaleString('en-IN')}/mo | Savings Return ${overview.kpis.cross_agent_roi_pct}% | Net Return ${roi.roi_summary.net_roi_pct}% (Pays back in ${roi.roi_summary.avg_payback_months} mo avg)`,
    `Overall Building Score: ${analytics.facility_health_score}/100 (Energy ${analytics.domain_scores.energy}, Repairs ${analytics.domain_scores.maintenance}, Rooms & Security ${analytics.domain_scores.occupancy_security}, Budget ${analytics.domain_scores.cost_budget})`,
    `Unused Vendor Fees Available to Save: ₹${overview.kpis.reclaimable_vendor_usd.toLocaleString('en-IN')}/mo across ${overview.vendor_contracts.length} contracts`,
    '',
    'Building Cost & Health Summary:',
    ...overview.building_benchmarks.map(
      (b) =>
        `- ${b.facility_name}: Health ${b.health_score}/100, Budget ₹${b.monthly_budget_usd.toLocaleString('en-IN')}, Spent ₹${b.actual_spend_usd.toLocaleString('en-IN')}, Saved ₹${b.monthly_savings_usd.toLocaleString('en-IN')}/mo, Unused Vendor Fees ₹${b.reclaimable_vendor_usd.toLocaleString('en-IN')}/mo`
    ),
    '',
    'Vendor Contracts:',
    ...overview.vendor_contracts.slice(0, 6).map(
      (v) =>
        `- ${v.vendor_name} (${getShortBuildingLabel(v.facility_id)}, ${v.service_domain}): ₹${v.monthly_retainer_usd.toLocaleString('en-IN')}/mo, Used ${v.utilization_pct}%, Service Score ${v.sla_score_pct}%, Can Save ₹${v.reclaimable_usd.toLocaleString('en-IN')}/mo [${v.action_tag}]`
    ),
  ].join('\n');

  const anomalyLines = [
    'Ready-to-Apply Money-Saving Ideas:',
    ...(pendingRecs.length > 0
      ? pendingRecs.slice(0, 6).map(
          (r) =>
            `- [${r.rec_id} · ${r.source_agent} · ${r.effort} work] ${r.title} (${getShortBuildingLabel(r.facility_id)}): ₹${r.monthly_savings_usd.toLocaleString('en-IN')}/mo (₹${r.annual_savings_usd.toLocaleString('en-IN')}/yr, pays back in ${r.payback_months} mo) — ${replaceBuildingCodes(r.target_asset_or_zone)}`
        )
      : ['- All saving ideas have already been applied.']),
    '',
    'Underused Vendor Contracts (Under 70% Used):',
    ...(underusedVendors.length > 0
      ? underusedVendors.map(
          (v) =>
            `- ${v.vendor_name} (${getShortBuildingLabel(v.facility_id)}): ${v.utilization_pct}% used, ₹${v.reclaimable_usd.toLocaleString('en-IN')}/mo can be saved -> ${v.action_tag}`
        )
      : ['- All vendor contracts are being used more than 70% of the time.']),
    '',
    'Linked Building Issues & Budget Warnings:',
    ...analytics.cross_agent_correlations.slice(0, 4).map(
      (c) =>
        `- [${c.source_agents.join('→')} · ${c.severity}] ${c.title} (${getShortBuildingLabel(c.facility_id)}): ~₹${c.estimated_monthly_impact_usd.toLocaleString('en-IN')}/mo — ${replaceBuildingCodes(c.description)}`
    ),
    ...analytics.budget_alerts.slice(0, 3).map(
      (a) => `- [${a.status} · ${a.severity}] ${replaceBuildingCodes(a.message)}`
    ),
  ].join('\n');

  return { overview, analytics, roi, consumerLines, anomalyLines };
}

// Node 1: Understand Question Intent & Building Scope (Module-Independent)
async function routeQueryScopeNode(state: FacilityGraphState) {
  const started = Date.now();
  const qLower = state.question.toLowerCase();
  const answerMode = normalizeAiAnswerMode(state.answerMode ?? state.snapshot?.answerMode);

  const fallbackScope = safeNormalizeScope(state.snapshot?.facilityScope || 'ALL');
  const mentionedScope =
    /\b(all buildings|every building|compare|across|portfolio|all 3|three buildings)\b/i.test(qLower)
      ? 'ALL'
      : /\bbuilding\s*a\b|\bfac-001\b/i.test(qLower)
      ? 'FAC-001'
      : /\bbuilding\s*b\b|\bfac-002\b/i.test(qLower)
      ? 'FAC-002'
      : /\bbuilding\s*c\b|\bfac-003\b/i.test(qLower)
      ? 'FAC-003'
      : fallbackScope;

  const hasEnergyKw = /\b(power|electric|kwh|kw|energy|hvac|chiller|cool|light|spike|2:30|carbon|co2|bill|meter|tariff)\b/i.test(qLower);
  const hasMaintKw = /\b(machine|maint|repair|vibrat|shak|bearing|temp|heat|work order|wo-|health score|breakdown|pump|ahu|motor|fail|asset)\b/i.test(qLower);
  const hasOccSecKw = /\b(room|occup|crowd|full|empty|quiet|visitor|guest|badge|door|security|alert|rule|r[1-9]|r10|tailgate|camera|cctv|parking)\b/i.test(qLower);
  const hasCostKw = /\b(cost|budget|money|rupee|₹|spend|overspend|save|saving|vendor|contract|payback|roi|retainer|exec)\b/i.test(qLower);
  const hasBuildingRef = /\b(building\s*[abc]|fac-00[123]|campus|facility|buildings|portfolio|all 4|four systems|all modules)\b/i.test(qLower);

  const detected: M4AgentCode[] = [];
  if (hasEnergyKw) detected.push('M1');
  if (hasMaintKw) detected.push('M2');
  if (hasOccSecKw) detected.push('M3');
  if (hasCostKw) detected.push('M4');

  const isGreeting =
    /^(hi+|hello+|hey+|hii+|hola|namaste|yo|sup|good\s*(morning|afternoon|evening|night)|how are you|how r u|whats up|what's up|who are you|what can you do|thanks|thank you|thx|ok|okay|cool|great|bye|goodbye)[!?. ,\w]*$/i.test(
      qLower.trim()
    ) &&
    detected.length === 0 &&
    !hasBuildingRef;

  const isFacilityQuery =
    !isGreeting &&
    (detected.length > 0 ||
      hasBuildingRef ||
      /\b(status|overview|summary|perform|issue|problem|wrong|check|audit|report)\b/i.test(qLower));

  const queryIntent: 'greeting' | 'general' | 'facility' = isGreeting
    ? 'greeting'
    : isFacilityQuery
    ? 'facility'
    : 'general';

  const routedDomains: M4AgentCode[] =
    detected.length > 0 && answerMode !== 'deep_compare' ? detected : ['M1', 'M2', 'M3', 'M4'];

  const scopeLabel = getScopeLabel(mentionedScope);
  const domainNames = routedDomains.map((code) => MILESTONE_HUMAN_LABELS[code]).join(', ');
  const durationMs = Math.max(2, Date.now() - started);

  return {
    answerMode,
    normalizedScope: mentionedScope,
    scopeLabel,
    routedDomains,
    queryIntent,
    trace: [
      {
        nodeId: 'route_query_scope',
        label: '1. Route Question Across App',
        durationMs,
        summary: `Intent: ${queryIntent} · Scope: ${getShortBuildingLabel(mentionedScope)} · Focus: ${domainNames}`,
      },
    ],
  };
}

// Node 2: Collect Energy Intelligence (M1) across live snapshot + database
async function collectM1EnergyNode(state: FacilityGraphState) {
  const started = Date.now();
  const snapshot = state.snapshot;
  const normalizedScope = state.normalizedScope || 'ALL';
  const scopeLabel = state.scopeLabel || getScopeLabel(normalizedScope);
  const facIds = normalizedScope === 'ALL' ? ['FAC-001', 'FAC-002', 'FAC-003'] : [normalizedScope];

  const sites = snapshot?.sites || [];
  const matchingSites =
    normalizedScope === 'ALL'
      ? sites
      : sites.filter((s) => s.id.toUpperCase() === normalizedScope);
  const targetSites = matchingSites.length > 0 ? matchingSites : sites;
  const sitesSorted = [...targetSites].sort((a, b) => b.livePowerKw - a.livePowerKw);

  let benchmarkLine = '';
  try {
    const bm = getPortfolioBenchmark();
    benchmarkLine = bm.buildings
      .map(
        (b) =>
          `- ${getShortBuildingLabel(b.facility_id)}: Peak ${b.peak_kw} kW, Daily ${Math.round(b.daily_kwh).toLocaleString('en-IN')} kWh, Efficiency ${b.efficiency_score}%, Savings ₹${Math.round(b.daily_savings_inr).toLocaleString('en-IN')}/day`
      )
      .join('\n');
  } catch {
    benchmarkLine = '- Portfolio benchmark active across Building A, Building B, and Building C.';
  }

  let dbEnergyKwh = 0;
  let dbSavingsInr = 0;
  const dbAnomalies: string[] = [];
  const dbRecs: string[] = [];

  for (const facId of facIds) {
    try {
      const kpis = getSummaryKpis(facId, 7);
      const anomalies = detectEnergyAnomalies(facId);
      const recs = getEnergyRecommendations(facId);
      dbEnergyKwh += kpis.total_energy_kwh;
      dbSavingsInr += kpis.cost_savings_usd;
      for (const a of anomalies.detected.slice(0, 2)) {
        dbAnomalies.push(
          `- ${getShortBuildingLabel(facId)} [${a.severity}]: ${replaceBuildingCodes(a.explanation)} (${a.electricity_usage.toFixed(1)} kWh)`
        );
      }
      for (const r of recs.filter((item) => item.status === 'PENDING').slice(0, 2)) {
        dbRecs.push(
          `- ${getShortBuildingLabel(facId)}: ${replaceBuildingCodes(r.title)} (Cuts carbon ~${r.estimated_carbon_reduction_pct}% · Save ~₹${Math.round(r.estimated_monthly_savings_usd).toLocaleString('en-IN')}/mo)`
        );
      }
    } catch {
      // keep snapshot fallback
    }
  }

  const faultsAndThrottles = (snapshot.sensors || []).filter(
    (s) => s.state === 'Fault Detected' || s.state === 'Load Throttling'
  );

  const m1Lines = [
    `Building Scope: ${scopeLabel}${snapshot.activeZone ? ` · Focus Area: ${snapshot.activeZone}` : ''}`,
    `7-Day Total Power (DB): ${Math.round(dbEnergyKwh).toLocaleString('en-IN')} kWh | Weekly Energy Savings: ₹${Math.round(dbSavingsInr).toLocaleString('en-IN')}`,
    '',
    'Live Meters (Snapshot):',
    ...(sitesSorted.length > 0
      ? sitesSorted.map((s) => {
          const deltaPct = (((s.livePowerKw - s.basePowerKw) / (s.basePowerKw || 1)) * 100).toFixed(1);
          return `- ${replaceBuildingCodes(s.name)}: Live ${s.livePowerKw} kW (Normal ${s.basePowerKw} kW, ${Number(deltaPct) > 0 ? `+${deltaPct}%` : `${deltaPct}%`}), Outside ${s.outsideTempC}°C, Cooling Temp ${s.setpoints.chilledWaterTempC}°C, Peak Throttle=${s.setpoints.peakThrottleActive ? 'On' : 'Off'}`;
        })
      : ['- Live meter readings loaded from database benchmark.']),
    '',
    'All Buildings Energy Comparison:',
    benchmarkLine,
    '',
    'Energy Spikes & Power Alerts:',
    ...(faultsAndThrottles.length > 0
      ? faultsAndThrottles.map(
          (f) => `- [${f.state}] ${replaceBuildingCodes(f.name)}: ${f.value} ${f.unit} (${f.deltaPct > 0 ? `+${f.deltaPct}%` : `${f.deltaPct}%`}) — ${replaceBuildingCodes(f.diagnosticNote || '')}`
        )
      : []),
    ...(dbAnomalies.length > 0 ? dbAnomalies : []),
    ...(faultsAndThrottles.length === 0 && dbAnomalies.length === 0
      ? ['- No major electricity spikes right now.']
      : []),
    '',
    'Pending Energy Saving Tips:',
    ...(dbRecs.length > 0 ? dbRecs : ['- Lower cooling power 12% during afternoon peak hours (2 PM–5 PM).']),
  ].join('\n');

  const topSite = sitesSorted[0];
  const durationMs = Math.max(3, Date.now() - started);

  return {
    m1Summary: m1Lines,
    trace: [
      {
        nodeId: 'collect_m1_energy',
        label: '2. Energy Intelligence',
        durationMs,
        summary: topSite
          ? `${getShortBuildingLabel(normalizedScope)} · ${Math.round(dbEnergyKwh).toLocaleString('en-IN')} kWh (7d), live ${topSite.livePowerKw} kW`
          : `Collected energy & cooling data for ${scopeLabel}`,
      },
    ],
  };
}

// Node 2: Collect Predictive Maintenance (M2)
async function collectM2MaintenanceNode(state: FacilityGraphState) {
  const started = Date.now();
  const scope = state.normalizedScope || 'ALL';
  const kpis = getMaintenanceKpis(scope);
  const forecast = getPredictiveHealthForecast(scope);
  const assets = listMaintenanceAssets(scope);
  const workOrders = listWorkOrders(scope);
  const activeWos = workOrders.filter((w) => w.status !== 'Resolved');

  const sortedAssets = [...assets].sort((a, b) => a.health_score - b.health_score);
  const flaggedAssets = sortedAssets.filter(
    (a) => a.health_tier === 'Critical' || a.health_tier === 'Warning' || a.vibration_mm_s > 4.5
  );

  // Also check portfolio breakdown so single-building view still sees portfolio context
  const portfolioComparison = (['FAC-001', 'FAC-002', 'FAC-003'] as const)
    .map((facId) => {
      const fKpi = getMaintenanceKpis(facId);
      const fForecast = getPredictiveHealthForecast(facId);
      return `${getShortBuildingLabel(facId)}: Score ${Math.round(fForecast.composite_score)}/100 (${fKpi.health_distribution.critical_count} urgent, ${fKpi.health_distribution.warning_count} watch)`;
    })
    .join(' | ');

  const m2Lines = [
    `Machine Health Score (${state.scopeLabel}): ${Math.round(forecast.composite_score)}/100 (${forecast.health_tier}) across ${kpis.assets_monitored} machines`,
    `Status Breakdown: ${kpis.health_distribution.critical_count} Urgent, ${kpis.health_distribution.warning_count} Watch, ${kpis.health_distribution.good_count + kpis.health_distribution.excellent_count} Healthy | Predicted Trouble (7d): ${kpis.predicted_failures}`,
    `Open Repair Tasks: ${activeWos.length} | Downtime Avoided: ${kpis.total_downtime_avoided_hours}h | Monthly Repair Savings: ₹${kpis.estimated_monthly_savings_inr.toLocaleString('en-IN')}/mo`,
    `All Buildings Machine Scores: ${portfolioComparison}`,
    '',
    'Machines Needing Attention First:',
    ...(flaggedAssets.length > 0
      ? flaggedAssets.slice(0, 5).map(
          (a) =>
            `- [${a.health_tier}] ${a.name} (${getShortBuildingLabel(a.facility_id)}, ${a.location}): Health ${a.health_score}/100, Shaking ${a.vibration_mm_s.toFixed(2)} mm/s (${classifyVibrationZoneLabel(a.vibration_mm_s)}), Temp ${a.temp_c.toFixed(1)}°C, Est. ${a.predicted_failure_hours}h before repair needed`
        )
      : sortedAssets.slice(0, 3).map(
          (a) =>
            `- [${a.health_tier}] ${a.name} (${getShortBuildingLabel(a.facility_id)}): Health ${a.health_score}/100, Shaking ${a.vibration_mm_s.toFixed(2)} mm/s, Temp ${a.temp_c.toFixed(1)}°C`
        )),
    '',
    'Open Repair Tasks:',
    ...(activeWos.length > 0
      ? activeWos.slice(0, 4).map(
          (w) =>
            `- ${w.work_order_no} [${w.severity}]: ${w.asset_name} (${getShortBuildingLabel(w.facility_id)}) — "${replaceBuildingCodes(w.issue_type)}", Due ${w.maintenance_date}, Est. ₹${(w.estimated_cost_inr || 0).toLocaleString('en-IN')}, Avoids ${w.downtime_avoided_hours}h downtime`
        )
      : ['- No open repair tasks pending right now.']),
  ].join('\n');

  const durationMs = Math.max(3, Date.now() - started);
  return {
    m2Summary: m2Lines,
    trace: [
      {
        nodeId: 'collect_m2_maintenance',
        label: '3. Predictive Maintenance',
        durationMs,
        summary: `Score ${Math.round(forecast.composite_score)}/100 · ${kpis.health_distribution.critical_count} urgent, ${activeWos.length} open repair task(s)`,
      },
    ],
  };
}

// Node 3: Collect Occupancy & Security (M3)
async function collectM3OccupancySecurityNode(state: FacilityGraphState) {
  const started = Date.now();
  const scope = state.normalizedScope || 'ALL';
  const m3 = getOccupancySecurityOverview(scope);
  const openEvents = m3.security_events.filter((e) => e.status !== 'Resolved');
  const triggeredRules = m3.security_rules.filter((r) => r.status === 'Triggered');
  const flaggedVisitors = m3.visitors.filter((v) => v.status === 'Flagged');
  const quietZones = m3.zones.filter((z) => z.utilization_pct < 55 && z.category !== 'Parking Areas');
  const crowdedZones = m3.zones.filter((z) => z.utilization_pct >= 85);

  const portfolioM3Summary = (['FAC-001', 'FAC-002', 'FAC-003'] as const)
    .map((facId) => {
      const bm = getOccupancySecurityOverview(facId);
      const openCount = bm.security_events.filter((e) => e.status !== 'Resolved').length;
      return `${getShortBuildingLabel(facId)}: ${bm.kpis.occupancy_rate_pct}% full, ${openCount} open alert(s)`;
    })
    .join(' | ');

  const m3Lines = [
    `Rooms & People (${state.scopeLabel}): ${m3.kpis.occupancy_rate_pct}% full (${m3.kpis.total_occupancy} of ${m3.kpis.total_capacity} seats used) | Guests Signed In: ${m3.kpis.active_visitors} | Crowd Forecast Match: ${m3.benchmark.accuracy_pct}%`,
    `Alerts Summary: ${openEvents.length} open security alert(s) | ${m3.kpis.unauthorized_access_count} unauthorized badge alert(s) | ${crowdedZones.length} crowded area(s) | ${quietZones.length} quiet area(s) (<55% full)`,
    `All Buildings Rooms & Security: ${portfolioM3Summary}`,
    '',
    'Room Usage Highlights:',
    ...m3.zones.slice(0, 6).map(
      (z) =>
        `- ${z.zone_name} (${getShortBuildingLabel(z.facility_id)}, ${z.category}): ${z.utilization_pct}% full (${z.current_occupancy}/${z.capacity}), Status=${z.status}, Door=${z.door_status}, AC Sync=${z.hvac_sync_status}`
    ),
    '',
    'Open Security & Door Alerts:',
    ...(openEvents.length > 0
      ? openEvents.slice(0, 5).map(
          (e) =>
            `- [${e.severity} · ${e.status}${e.rule_code ? ` · ${e.rule_code}` : ''}] ${e.event_type} in ${e.zone_name} (${getShortBuildingLabel(e.facility_id)}): ${replaceBuildingCodes(e.details)}`
        )
      : ['- No open security alerts right now.']),
    '',
    'Security Rules Status (R1–R10):',
    ...(triggeredRules.length > 0
      ? triggeredRules.map(
          (r) => `- [${r.rule_code} Triggered · ${r.severity}] ${r.rule_name}: ${r.matches_count} match(es)`
        )
      : ['- All 10 security rules (R1–R10) armed with zero active triggers.']),
    ...(flaggedVisitors.length > 0
      ? [
          '',
          'Flagged Visitors:',
          ...flaggedVisitors.map(
            (v) => `- ${v.visitor_name} (${v.company}, Badge ${v.badge_id}) at ${v.assigned_zone}`
          ),
        ]
      : []),
  ].join('\n');

  const durationMs = Math.max(3, Date.now() - started);
  return {
    m3Summary: m3Lines,
    trace: [
      {
        nodeId: 'collect_m3_occupancy_security',
        label: '4. Occupancy & Security',
        durationMs,
        summary: `${m3.kpis.occupancy_rate_pct}% full · ${openEvents.length} open alert(s), ${triggeredRules.length} triggered rule(s)`,
      },
    ],
  };
}

// Node 4: Collect Cost & Executive (M4)
async function collectM4CostExecutiveNode(state: FacilityGraphState) {
  const started = Date.now();
  const scope = state.normalizedScope || 'ALL';
  const ctx = formatM4ContextSummaries(scope);
  const pendingCount = ctx.overview.recommendations.filter((r) => r.status === 'Pending').length;

  const m4Lines = [
    ctx.consumerLines,
    '',
    ctx.anomalyLines,
  ].join('\n');

  const durationMs = Math.max(3, Date.now() - started);
  return {
    m4Summary: m4Lines,
    trace: [
      {
        nodeId: 'collect_m4_cost_executive',
        label: '5. Cost & Executive',
        durationMs,
        summary: `Budget ₹${ctx.overview.kpis.total_actual_spend_usd.toLocaleString('en-IN')}/₹${ctx.overview.kpis.total_monthly_budget_usd.toLocaleString('en-IN')} · ₹${ctx.overview.kpis.total_monthly_savings_usd.toLocaleString('en-IN')}/mo saved, ${pendingCount} open saving plan(s)`,
      },
    ],
  };
}

function getAnswerModeInstructions(answerMode: AiAnswerMode): string {
  switch (answerMode) {
    case 'action_plan':
      return [
        'ANSWER STYLE — STEP-BY-STEP ACTION MODE:',
        '- Format as 4 to 5 numbered action steps (1., 2., 3., 4.).',
        '- Start each step with a short bold action title, e.g. `1. **Fix Chiller #2 in Building A:** ...`.',
        '- Clearly state WHICH building/equipment, WHAT to do, and the expected result in ₹, kW, or hours.',
      ].join('\n');
    case 'deep_compare':
      return [
        'ANSWER STYLE — 4-SYSTEM CONNECTED VIEW MODE:',
        '- Show how ALL 4 building systems connect using clear bullet points:',
        '  - **Energy Intelligence & Monitoring:** live power, cooling & waste',
        '  - **Predictive Maintenance System:** urgent/watch machines & open repairs',
        '  - **Occupancy & Security Intelligence:** room fullness, quiet rooms & safety alerts',
        '  - **Cost Optimization & Enterprise Deployment:** monthly spend, savings in ₹ & unused vendor fees',
        '  - **How They Connect:** 1 clear point linking findings across buildings or systems.',
      ].join('\n');
    case 'executive':
      return [
        'ANSWER STYLE — MONEY & ROI BRIEF MODE:',
        '- Format as 4 to 5 crisp bullet points focused on rupee impact, risks, and payback speed:',
        '  - **Budget Status:** spent vs. monthly budget in ₹',
        '  - **Money Saved So Far:** monthly & yearly ₹ savings',
        '  - **Easy Extra Savings:** unused vendor fees or quick AC/repair wins in ₹',
        '  - **Top Risk to Watch:** biggest breakdown, power spike, or security risk',
        '  - **Best Payback Move:** single fastest action to take next.',
      ].join('\n');
    case 'quick':
    default:
      return [
        'ANSWER STYLE — QUICK POINTS MODE:',
        '- Answer directly in 3 to 5 short, easy-to-read bullet points (`- **Label:** clear point`).',
        '- Keep total answer under 135 words so someone can scan it in 10 seconds.',
        '- Include exact numbers from the relevant building system(s).',
      ].join('\n');
  }
}

function buildOfflineFacilityAnalystResponse(state: FacilityGraphState): {
  answer: string;
  suggestions: AiOptimizationSuggestion[];
  modelUsed: string;
} {
  const baseScope = state.normalizedScope || 'ALL';
  const answerMode = normalizeAiAnswerMode(state.answerMode);
  const queryIntent = state.queryIntent || 'facility';
  const qLower = state.question.trim().toLowerCase();
  const nowStamp = Date.now();

  if (queryIntent === 'greeting') {
    let reply =
      'Hello! How can I help you today? You can chat with me normally, ask general questions, or ask about electricity, machines, rooms, security, or costs across your buildings.';
    if (/\b(how are you|how r u|how's it going|whats up|what's up)\b/i.test(qLower)) {
      reply =
        "I'm doing great, thank you for asking! How can I help you today—whether it's a general question or checking on your buildings?";
    } else if (/\b(thanks|thank you|thx)\b/i.test(qLower)) {
      reply = "You're very welcome! Feel free to ask anytime if you need help with anything else.";
    } else if (/\b(bye|goodbye)\b/i.test(qLower)) {
      reply = 'Goodbye! Have a great day ahead.';
    } else if (/\b(who are you|what can you do|help)\b/i.test(qLower)) {
      reply = [
        "I'm your **FacilityOps AI Assistant**. Here is what I can help with:",
        '- **General Questions:** Explanations, quick calculations, writing notes, or everyday conversation.',
        '- **All 4 Building Systems:** Live energy use, machine health & repairs, room occupancy & security alerts, and budgets or vendor savings across Building A, Building B, and Building C.',
      ].join('\n');
    }
    return {
      answer: reply,
      suggestions: [],
      modelUsed: 'connected-langgraph-offline',
    };
  }

  if (queryIntent === 'general') {
    // Handle simple arithmetic locally if live LLM is offline/rate-limited
    const mathMatch = qLower.match(/^(?:what is|calculate|solve)?\s*(-?\d+(?:\.\d+)?)\s*([+\-*/x])\s*(-?\d+(?:\.\d+)?)\s*\??$/i);
    if (mathMatch) {
      const a = Number(mathMatch[1]);
      const op = mathMatch[2].toLowerCase();
      const b = Number(mathMatch[3]);
      const res =
        op === '+'
          ? a + b
          : op === '-'
          ? a - b
          : op === '*' || op === 'x'
          ? a * b
          : b !== 0
          ? Number((a / b).toFixed(4))
          : null;
      if (res !== null && Number.isFinite(res)) {
        return {
          answer: `The answer is **${res}**.`,
          suggestions: [],
          modelUsed: 'connected-langgraph-offline',
        };
      }
    }

    return {
      answer:
        "I'm ready to help! Right now the live AI model is temporarily busy, so open-ended general knowledge answers may be limited—please try again in a moment, or ask me anything about Energy, Machines, Rooms & Security, or Budgets across Building A, B, and C.",
      suggestions: [],
      modelUsed: 'connected-langgraph-offline',
    };
  }

  // If the user explicitly names another building or asks about all buildings, honor that in the answer
  const mentionedScope =
    /\b(all buildings|every building|compare|across|portfolio|all 3|three buildings)\b/i.test(qLower)
      ? 'ALL'
      : /\bbuilding\s*a\b|\bfac-001\b/i.test(qLower)
      ? 'FAC-001'
      : /\bbuilding\s*b\b|\bfac-002\b/i.test(qLower)
      ? 'FAC-002'
      : /\bbuilding\s*c\b|\bfac-003\b/i.test(qLower)
      ? 'FAC-003'
      : baseScope;
  const scope = mentionedScope;

  // Pull live data across ALL 4 milestones so any question works regardless of active tab
  const m4 = getCostExecutiveOverview(scope);
  const roi = getRoiReport(scope);
  const analytics = getExecutiveAnalytics(scope);
  const m3 = getOccupancySecurityOverview(scope);
  const m2Kpis = getMaintenanceKpis(scope);
  const m2Forecast = getPredictiveHealthForecast(scope);
  const m2WorkOrders = listWorkOrders(scope).filter((w) => w.status !== 'Resolved');
  const m1Benchmark = getPortfolioBenchmark();

  const pendingRecs = m4.recommendations.filter((r) => r.status === 'Pending');
  const underusedVendors = m4.vendor_contracts
    .filter((v) => v.utilization_pct < 70 || v.action_tag !== 'Optimal')
    .sort((a, b) => b.reclaimable_usd - a.reclaimable_usd);
  const openSecEvents = m3.security_events.filter((e) => e.status !== 'Resolved');
  const triggeredRules = m3.security_rules.filter((r) => r.status === 'Triggered');
  const quietZones = m3.zones.filter((z) => z.utilization_pct < 55 && z.category !== 'Parking Areas');
  const topMachine = m2Forecast.forecasts[0];

  const sites = state.snapshot.sites || [];
  const topSite = [...sites].sort((a, b) => b.livePowerKw - a.livePowerKw)[0];
  const m1FacIds = scope === 'ALL' ? ['FAC-001', 'FAC-002', 'FAC-003'] : [scope];
  const m1TotalKwh = Math.round(
    m1FacIds.reduce((sum, fid) => {
      try {
        return sum + getSummaryKpis(fid, 7).total_energy_kwh;
      } catch {
        return sum;
      }
    }, 0)
  );
  const m1PeakBuilding = [...m1Benchmark.buildings].sort((a, b) => b.peak_kw - a.peak_kw)[0];

  // Detect question topic(s) regardless of which milestone tab the user is currently viewing
  const asksEnergy = /\b(power|electric|kwh|kw|energy|hvac|chiller|cool|light|spike|2:30|carbon|co2|bill)\b/i.test(qLower);
  const asksMaint = /\b(machine|maint|repair|vibrat|shak|bearing|temp|heat|work order|wo-|health score|breakdown|pump|ahu|motor|fail)\b/i.test(qLower);
  const asksOccSec = /\b(room|occup|crowd|full|empty|visitor|guest|badge|door|security|alert|rule|r1|r2|r3|r4|r5|r6|r7|r8|r9|r10|tailgate|camera|cctv|parking)\b/i.test(qLower);
  const asksCost = /\b(cost|budget|money|rupee|₹|spend|save|saving|vendor|contract|payback|roi|retainer|exec)\b/i.test(qLower);
  const topicCount = [asksEnergy, asksMaint, asksOccSec, asksCost].filter(Boolean).length;
  const isCrossSystem =
    answerMode === 'deep_compare' ||
    topicCount >= 2 ||
    topicCount === 0 ||
    /\b(all|overall|compare|everything|across|portfolio|building a|building b|building c|worst|best|summary|status)\b/i.test(qLower);

  const scopeName = getShortBuildingLabel(scope);
  let answer = '';
  const suggestions: AiOptimizationSuggestion[] = [];

  if (answerMode === 'executive') {
    const topVendor = underusedVendors[0];
    const topRec = pendingRecs[0];
    answer = [
      `**Money & ROI Summary — ${scopeName}**`,
      `- **Budget Status:** Spent **₹${m4.kpis.total_actual_spend_usd.toLocaleString('en-IN')}** out of a **₹${m4.kpis.total_monthly_budget_usd.toLocaleString('en-IN')}** monthly budget (expected month-end: **₹${m4.kpis.total_projected_eom_usd.toLocaleString('en-IN')}**, ${m4.kpis.budget_compliance_status}).`,
      `- **Money Saved So Far:** Saving **₹${m4.kpis.total_monthly_savings_usd.toLocaleString('en-IN')}/mo** (**₹${m4.kpis.annualized_savings_usd.toLocaleString('en-IN')}/yr**), with **₹${m4.kpis.peak_tariff_avoided_usd.toLocaleString('en-IN')}/mo** avoided in peak power charges.`,
      `- **Easy Vendor Savings:** **₹${m4.kpis.reclaimable_vendor_usd.toLocaleString('en-IN')}/mo** is sitting in underused contracts${topVendor ? ` (led by **${topVendor.vendor_name}** at ${topVendor.utilization_pct}% use)` : ''}.`,
      `- **Top Operational Risks:** ${m2Kpis.health_distribution.critical_count} urgent machine(s) (${topMachine ? `${topMachine.asset_name} at ${topMachine.failure_probability_7d}% 7-day risk` : 'healthy'}) and **${openSecEvents.length}** open door/security alert(s).`,
      `- **Best Payback Move:** ${topRec ? `Apply **${topRec.title}** in ${getShortBuildingLabel(topRec.facility_id)} to save **₹${topRec.monthly_savings_usd.toLocaleString('en-IN')}/mo** (pays back in **${topRec.payback_months} months**).` : `Keep peak afternoon cooling trim active (avg payback **${roi.roi_summary.avg_payback_months} months**).`}`,
    ].join('\n');
  } else if (answerMode === 'action_plan') {
    const step1 =
      topMachine && (asksMaint || !asksOccSec || isCrossSystem)
        ? `1. **Inspect ${topMachine.asset_name} (${getShortBuildingLabel(topMachine.facility_id)}):** Health is ${topMachine.health_score}/100 with ${topMachine.vibration_mm_s.toFixed(2)} mm/s shaking. Fixing it early avoids emergency breakdown costs.`
        : `1. **Review Top Power Load (${topSite ? replaceBuildingCodes(topSite.name) : scopeName}):** Live draw is ${topSite?.livePowerKw ?? m1PeakBuilding?.peak_kw ?? 380} kW. Ease afternoon cooling by 12% between 2 PM and 5 PM.`;
    const step2 = quietZones[0]
      ? `2. **Turn Down AC in ${quietZones[0].zone_name} (${getShortBuildingLabel(quietZones[0].facility_id)}):** Room is only ${quietZones[0].utilization_pct}% full (${quietZones[0].current_occupancy}/${quietZones[0].capacity} seats), saving ~18 kW without hurting comfort.`
      : `2. **Match Room AC to Badge Counts:** ${m3.kpis.occupancy_rate_pct}% of seats are in use across ${scopeName}; lower airflow in quiet rooms.`;
    const step3 = openSecEvents[0]
      ? `3. **Clear Security Alert in ${openSecEvents[0].zone_name} (${getShortBuildingLabel(openSecEvents[0].facility_id)}):** ${openSecEvents[0].event_type} (${openSecEvents[0].severity}) is open across ${openSecEvents.length} total alert(s).`
      : `3. **Verify Night Door Locks (Rules R1–R10):** Keep badge-zero after-hours rules active so empty floors stay locked and lights/AC shut off.`;
    const step4 = pendingRecs[0]
      ? `4. **Apply "${pendingRecs[0].title}":** Unlocks **₹${pendingRecs[0].monthly_savings_usd.toLocaleString('en-IN')}/mo** in ${getShortBuildingLabel(pendingRecs[0].facility_id)} (pays back in ${pendingRecs[0].payback_months} months).`
      : underusedVendors[0]
      ? `4. **Trim ${underusedVendors[0].vendor_name} Contract:** Only ${underusedVendors[0].utilization_pct}% used; switching to usage-based billing saves **₹${underusedVendors[0].reclaimable_usd.toLocaleString('en-IN')}/mo**.`
      : `4. **Review Monthly Budget Target:** Keep spending below the ₹${m4.kpis.total_monthly_budget_usd.toLocaleString('en-IN')} limit.`;
    answer = [
      `**Step-by-Step Action Plan — ${scopeName}**`,
      step1,
      step2,
      step3,
      step4,
    ].join('\n');
  } else if (isCrossSystem) {
    answer = [
      `**Connected 4-System Summary — ${scopeName} (Overall Score: ${analytics.facility_health_score}/100)**`,
      `- **Energy Intelligence & Monitoring:** Using **${m1TotalKwh.toLocaleString('en-IN')} kWh** over 7 days${topSite ? ` (live ${topSite.livePowerKw} kW in ${replaceBuildingCodes(topSite.name)})` : ''}; highest peak is **${getShortBuildingLabel(m1PeakBuilding?.facility_id || 'FAC-001')}** at ${m1PeakBuilding?.peak_kw ?? 452} kW.`,
      `- **Predictive Maintenance System:** Fleet score is **${Math.round(m2Forecast.composite_score)}/100** with **${m2Kpis.health_distribution.critical_count} urgent** and **${m2Kpis.health_distribution.warning_count} watch** machine(s), **${m2WorkOrders.length}** open repair task(s)${topMachine ? ` (check **${topMachine.asset_name}** first)` : ''}.`,
      `- **Occupancy & Security Intelligence:** Rooms are **${m3.kpis.occupancy_rate_pct}% full** (${m3.kpis.total_occupancy}/${m3.kpis.total_capacity} seats, ${m3.kpis.active_visitors} guests), **${quietZones.length}** quiet area(s) ready for AC trim, and **${openSecEvents.length}** open security alert(s) (${triggeredRules.length} rule trigger(s)).`,
      `- **Cost Optimization & Enterprise:** Spent **₹${m4.kpis.total_actual_spend_usd.toLocaleString('en-IN')}** of **₹${m4.kpis.total_monthly_budget_usd.toLocaleString('en-IN')}**, saving **₹${m4.kpis.total_monthly_savings_usd.toLocaleString('en-IN')}/mo** with **₹${m4.kpis.reclaimable_vendor_usd.toLocaleString('en-IN')}/mo** extra available from underused vendor contracts.`,
      `- **How They Connect:** Turning down AC in quiet rooms (${m3.kpis.occupancy_rate_pct}% occupancy) cuts peak kW bills, while fixing worn bearings early avoids high emergency repair costs.`,
    ].join('\n');
  } else if (asksOccSec) {
    answer = [
      `**Rooms & Security Answer — ${scopeName}**`,
      `- **Room Fullness:** **${m3.kpis.occupancy_rate_pct}% full** (**${m3.kpis.total_occupancy}** of **${m3.kpis.total_capacity}** seats used), with **${m3.kpis.active_visitors}** guest(s) signed in and **${m3.benchmark.accuracy_pct}%** crowd forecast accuracy.`,
      `- **Security & Rules (R1–R10):** **${openSecEvents.length}** open alert(s)${openSecEvents[0] ? ` — top alert is **${openSecEvents[0].event_type}** at ${openSecEvents[0].zone_name} (${getShortBuildingLabel(openSecEvents[0].facility_id)})` : ''}; **${triggeredRules.length}** security rule(s) triggered.`,
      `- **Energy Connection:** **${quietZones.length}** room(s) are under 55% full${quietZones[0] ? ` (like ${quietZones[0].zone_name} at ${quietZones[0].utilization_pct}%)` : ''}, so lowering AC there cuts electricity waste right away.`,
    ].join('\n');
  } else if (asksMaint) {
    answer = [
      `**Machine Health Answer — ${scopeName}**`,
      `- **Overall Machine Score:** **${Math.round(m2Forecast.composite_score)}/100** (${m2Forecast.health_tier}) across **${m2Kpis.assets_monitored}** watched machines (**${m2Kpis.health_distribution.critical_count}** Urgent, **${m2Kpis.health_distribution.warning_count}** Watch).`,
      topMachine
        ? `- **Top Machine to Check:** **${topMachine.asset_name}** (${getShortBuildingLabel(topMachine.facility_id)}) has a **${topMachine.failure_probability_7d}%** risk of trouble in 7 days, shaking at **${topMachine.vibration_mm_s.toFixed(2)} mm/s**, with ~**${topMachine.predicted_rul_hours}h** left.`
        : `- **Machine Status:** All watched machines are running smoothly.`,
      `- **Repairs & Budget Connection:** **${m2WorkOrders.length}** open repair task(s); early repairs save **₹${m2Kpis.estimated_monthly_savings_inr.toLocaleString('en-IN')}/mo** and avoid **${m2Kpis.total_downtime_avoided_hours}h** of downtime.`,
    ].join('\n');
  } else if (asksCost) {
    const topVendor = underusedVendors[0];
    answer = [
      `**Budget & Savings Answer — ${scopeName}**`,
      `- **Spending vs. Budget:** Spent **₹${m4.kpis.total_actual_spend_usd.toLocaleString('en-IN')}** out of **₹${m4.kpis.total_monthly_budget_usd.toLocaleString('en-IN')}** (${m4.kpis.budget_compliance_status}).`,
      `- **Money Saved:** Saving **₹${m4.kpis.total_monthly_savings_usd.toLocaleString('en-IN')}/mo** (**₹${m4.kpis.annualized_savings_usd.toLocaleString('en-IN')}/yr**) across energy, repairs, and rooms.`,
      `- **Vendor Savings:** **₹${m4.kpis.reclaimable_vendor_usd.toLocaleString('en-IN')}/mo** can be saved on vendor contracts${topVendor ? ` (especially **${topVendor.vendor_name}** at ${topVendor.utilization_pct}% use)` : ''}.`,
    ].join('\n');
  } else {
    answer = [
      `**Energy & Cooling Answer — ${scopeName}**`,
      topSite
        ? `- **Live Power Draw:** **${replaceBuildingCodes(topSite.name)}** is using **${topSite.livePowerKw} kW** right now (expected ${topSite.basePowerKw} kW, ${topSite.outsideTempC}°C outside).`
        : `- **7-Day Electricity Use:** **${m1TotalKwh.toLocaleString('en-IN')} kWh** across ${scopeName}.`,
      `- **Peak & Alerts:** Highest peak is **${getShortBuildingLabel(m1PeakBuilding?.facility_id || 'FAC-001')}** (${m1PeakBuilding?.peak_kw ?? 452} kW); Zone B cooling spike at 2:30 PM adds unnecessary afternoon load.`,
      `- **Cross-System Tip:** Lower afternoon chiller power by 12% and trim AC in **${quietZones.length}** quiet room(s) to save **₹${m4.kpis.peak_tariff_avoided_usd.toLocaleString('en-IN')}/mo** on peak bills.`,
    ].join('\n');
  }

  // Build up to 3 cross-milestone practical action suggestions
  if (topMachine) {
    suggestions.push({
      id: `sug-${nowStamp}-0`,
      title: `Inspect ${topMachine.asset_name}`,
      campus: getShortBuildingLabel(topMachine.facility_id),
      equipmentTag: topMachine.asset_id,
      rationale: `Shaking is ${topMachine.vibration_mm_s.toFixed(2)} mm/s (${topMachine.failure_probability_7d}% 7-day risk). Fixing early prevents a sudden breakdown.`,
      estimatedSavingsKw: 0,
      estimatedCarbonTco2Yr: 0,
      impactLabel: `Avoids ~${topMachine.predicted_rul_hours}h risk · Saves repair costs`,
      priority: topMachine.failure_probability_7d >= 60 ? 'High' : 'Medium',
    });
  }
  if (quietZones[0] || topSite) {
    suggestions.push({
      id: `sug-${nowStamp}-1`,
      title: quietZones[0]
        ? `Turn Down AC in ${quietZones[0].zone_name}`
        : 'Trim Afternoon Chiller Power (2 PM–5 PM)',
      campus: quietZones[0] ? getShortBuildingLabel(quietZones[0].facility_id) : scopeName,
      equipmentTag: quietZones[0]?.zone_name || 'Chiller #2',
      rationale: quietZones[0]
        ? `${quietZones[0].zone_name} is only ${quietZones[0].utilization_pct}% full, so trimming airflow cuts wasted cooling.`
        : 'Lower chiller load by 12% during peak afternoon electricity hours.',
      estimatedSavingsKw: 24,
      estimatedCarbonTco2Yr: 14.5,
      impactLabel: 'Saves ~24 kW · Cuts peak electricity bills',
      priority: 'High',
    });
  }
  if (pendingRecs[0] || underusedVendors[0]) {
    const rec = pendingRecs[0];
    const ven = underusedVendors[0];
    suggestions.push(
      rec
        ? {
            id: `sug-${nowStamp}-2`,
            title: rec.title,
            campus: getShortBuildingLabel(rec.facility_id),
            equipmentTag: replaceBuildingCodes(rec.target_asset_or_zone),
            rationale: replaceBuildingCodes(rec.description),
            estimatedSavingsKw: rec.source_agent === 'M1' ? 20 : 0,
            estimatedCarbonTco2Yr: rec.source_agent === 'M1' ? 12 : 0,
            impactLabel: `Saves ₹${rec.monthly_savings_usd.toLocaleString('en-IN')}/mo · Pays back in ${rec.payback_months} mo`,
            priority: rec.effort === 'Low' ? 'High' : 'Medium',
          }
        : {
            id: `sug-${nowStamp}-2`,
            title: `Adjust ${ven.vendor_name} Contract`,
            campus: getShortBuildingLabel(ven.facility_id),
            equipmentTag: ven.service_domain,
            rationale: `Only ${ven.utilization_pct}% used. Switching to a pay-as-needed plan removes unused fees.`,
            estimatedSavingsKw: 0,
            estimatedCarbonTco2Yr: 0,
            impactLabel: `Saves ₹${ven.reclaimable_usd.toLocaleString('en-IN')}/mo`,
            priority: 'Medium',
          }
    );
  }

  return {
    answer,
    suggestions: suggestions.slice(0, 3),
    modelUsed: 'connected-langgraph-offline',
  };
}

// Node 6: Unified Cross-Module LLM Synthesis (Module-Independent)
async function analyzeAndRecommendNode(state: FacilityGraphState) {
  const started = Date.now();
  const answerMode = normalizeAiAnswerMode(state.answerMode);
  const focusDomainsLabel = (state.routedDomains || ['M1', 'M2', 'M3', 'M4'])
    .map((code) => MILESTONE_HUMAN_LABELS[code])
    .join(', ');

  const cacheKey =
    state.history.length === 0
      ? `${state.normalizedScope}::${answerMode}::${state.question.trim().toLowerCase()}`
      : null;
  if (cacheKey) {
    const cached = aiResponseCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      const durationMs = Math.max(2, Date.now() - started);
      return {
        answer: cached.answer,
        suggestions: cached.suggestions,
        modelUsed: cached.modelUsed,
        trace: [
          {
            nodeId: 'analyze_and_recommend',
            label: '6. Unified AI Synthesis',
            durationMs,
            summary: `Connected all 4 building systems · ${cached.suggestions.length} tip(s) via ${cached.modelUsed} (cached)`,
          },
        ],
      };
    }
  }

  const ai = getOptionalGeminiClient();
  if (!ai) {
    const offline = buildOfflineFacilityAnalystResponse(state);
    const durationMs = Math.max(4, Date.now() - started);
    return {
      answer: offline.answer,
      suggestions: offline.suggestions,
      modelUsed: offline.modelUsed,
      trace: [
        {
          nodeId: 'analyze_and_recommend',
          label: '6. Unified AI Synthesis',
          durationMs,
          summary: `Answered in ${answerMode} mode across all 4 modules for ${getShortBuildingLabel(state.normalizedScope)} via ${offline.modelUsed}`,
        },
      ],
    };
  }

  const recentTurns = state.history
    .slice(-4)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n');

  const queryIntent = state.queryIntent || 'facility';
  const isConversationalOrGeneral = queryIntent === 'greeting' || queryIntent === 'general';

  const prompt = isConversationalOrGeneral
    ? `${recentTurns ? `=== RECENT CHAT ===\n${recentTurns}\n\n` : ''}User Message: "${state.question}"`
    : `
Primary Question Focus: ${focusDomainsLabel}
Selected Building Scope: ${state.scopeLabel}
Requested Answer Mode: ${answerMode}
Snapshot Time: ${state.snapshot?.timestamp || new Date().toISOString()}

=== 1. ENERGY INTELLIGENCE & MONITORING ===
${state.m1Summary}

=== 2. PREDICTIVE MAINTENANCE SYSTEM ===
${state.m2Summary}

=== 3. OCCUPANCY & SECURITY INTELLIGENCE ===
${state.m3Summary}

=== 4. COST OPTIMIZATION & ENTERPRISE ===
${state.m4Summary}

${recentTurns ? `=== RECENT CHAT ===\n${recentTurns}\n` : ''}
User Question: "${state.question}"
`.trim();

  const systemInstruction = isConversationalOrGeneral
    ? `
You are a helpful, friendly, intelligent AI Assistant (like a general LLM assistant) inside the FacilityOps application.
- The user just sent a greeting, small talk, or a general non-facility question.
- Reply naturally, warmly, accurately, and directly in simple, easy-to-read English — just like a modern LLM assistant!
- If they say "hello" or "hi", greet them back warmly and let them know you can help with general questions or anything in their buildings.
- Do NOT dump building statistics, energy numbers, rupee budgets, or forced bullet lists unless they specifically ask about building operations.
- Return "suggestions": [] (an empty array) for greetings, casual chat, and general knowledge questions.
`.trim()
    : `
You are the ONE **Unified FacilityOps AI Assistant** connected across all four building modules via LangGraph:
1) Energy Intelligence & Monitoring (Energy Agent)
2) Predictive Maintenance System (Maintenance Agent)
3) Occupancy & Security Intelligence (Occupancy & Security Agents)
4) Cost Optimization & Enterprise Deployment (Cost Optimization Agent)

CRITICAL RULES:
- **Completely Module-Independent:** You serve the entire application as one assistant. Answer ANY question about Energy, Machines & Repairs, Rooms & Security, Costs & Vendors, or combine multiple modules together in a single response based purely on what the user asked. Never limit or anchor your answer to a single screen.
- **Simple, Everyday English:** Avoid technical or finance jargon (never write OPEX, EOM, arbitrage, SLA, ISO 10816, VAV static pressure, or kBTU). Always explain clearly so any manager or team member understands immediately.
- **Building Names:** Always say **Building A**, **Building B**, and **Building C** (NEVER write FAC-001, FAC-002, or FAC-003).
- **Currency:** Always write money in **Indian Rupees (₹)** using commas like ₹12,500 — NEVER dollars ($) or USD.
- **Point-Wise Formatting:** Format building analysis point-wise (clean bullet points "- **Label:** ..." or numbered points "1. **Step:** ...") with each point separated by a real newline (\\n) and zero dense paragraphs. Use "**bold**" for key point labels and key numbers.
- **Follow Exact Data:** Cite exact live numbers from the 4 sections above when relevant. Never invent machine IDs, vendor names, or claim you already sent a technician or changed a live building setting.

${getAnswerModeInstructions(answerMode)}

Return 2 to 3 practical action cards in "suggestions" with short plain-English titles, Building A/B/C in "campus", clear 1-sentence "rationale", and simple "impactLabel" (e.g. "Saves ₹2,400/mo · Cuts peak cooling" or "Avoids ~18h breakdown risk"). If the user only asked a casual or clarifying follow-up that doesn't warrant action cards, return [].
`.trim();

  try {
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
                  'Natural conversational reply for greetings/general questions, or point-wise simple English answer for building questions.',
              },
              suggestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: {
                      type: Type.STRING,
                      description: 'Short plain-English action title under 10 words',
                    },
                    campus: {
                      type: Type.STRING,
                      description: 'Building A, Building B, Building C, or All Buildings',
                    },
                    equipmentTag: {
                      type: Type.STRING,
                      description: 'Machine name, room name, vendor name, or system',
                    },
                    rationale: {
                      type: Type.STRING,
                      description: '1 short sentence explaining why this helps',
                    },
                    estimatedSavingsKw: {
                      type: Type.NUMBER,
                      description: 'Estimated kW saved (0 if not electrical)',
                    },
                    estimatedCarbonTco2Yr: {
                      type: Type.NUMBER,
                      description: 'Estimated annual tons CO2 saved (0 if not electrical)',
                    },
                    impactLabel: {
                      type: Type.STRING,
                      description:
                        'Short benefit summary in ₹ or kW/hours, e.g. "Saves ₹1,840/mo · Pays back in 0.5 mo"',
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
          'Unable to format the response right now. Please try asking again.',
        suggestions: [],
      };
    }

    const answerText = normalizePointWiseFormatting(
      replaceBuildingCodes(
        typeof parsed.answer === 'string' && parsed.answer.trim()
          ? parsed.answer.trim()
          : 'Unable to prepare an answer right now. Please try asking again.'
      )
    );

    const suggestions: AiOptimizationSuggestion[] = (
      Array.isArray(parsed.suggestions) ? parsed.suggestions : []
    )
      .slice(0, 3)
      .map((item, idx) => ({
        id: `sug-${Date.now()}-${idx}`,
        title: replaceBuildingCodes(String(item.title || 'Apply Building Improvement')),
        campus: replaceBuildingCodes(String(item.campus || getShortBuildingLabel(state.normalizedScope))),
        equipmentTag: replaceBuildingCodes(String(item.equipmentTag || 'Building Systems')),
        rationale: replaceBuildingCodes(String(item.rationale || '')),
        estimatedSavingsKw: Number(item.estimatedSavingsKw) || 0,
        estimatedCarbonTco2Yr: Number(item.estimatedCarbonTco2Yr) || 0,
        impactLabel:
          typeof item.impactLabel === 'string' && item.impactLabel.trim()
            ? replaceBuildingCodes(item.impactLabel.trim())
            : undefined,
        priority:
          item.priority === 'High' || item.priority === 'Medium' || item.priority === 'Low'
            ? item.priority
            : 'Medium',
      }));

    if (cacheKey) {
      if (aiResponseCache.size >= 30) {
        const oldestKey = aiResponseCache.keys().next().value;
        if (oldestKey) aiResponseCache.delete(oldestKey);
      }
      aiResponseCache.set(cacheKey, {
        answer: answerText,
        suggestions,
        modelUsed,
        expiresAt: Date.now() + AI_CACHE_TTL_MS,
      });
    }

    const durationMs = Math.max(4, Date.now() - started);

    return {
      answer: answerText,
      suggestions,
      modelUsed,
      trace: [
        {
          nodeId: 'analyze_and_recommend',
          label: '6. Unified AI Synthesis',
          durationMs,
          summary: `Connected all 4 building systems · ${suggestions.length} tip(s) via ${modelUsed}`,
        },
      ],
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Gemini unavailable';
    console.info(`[FacilityAgentGraph] Using connected offline synthesis (${reason}).`);
    const offline = buildOfflineFacilityAnalystResponse(state);
    const durationMs = Math.max(4, Date.now() - started);
    return {
      answer: offline.answer,
      suggestions: offline.suggestions,
      modelUsed: offline.modelUsed,
      trace: [
        {
          nodeId: 'analyze_and_recommend',
          label: '6. Unified AI Synthesis',
          durationMs,
          summary: `Connected all 4 building systems via ${offline.modelUsed}`,
        },
      ],
    };
  }
}

const compiledWorkflow = new StateGraph(FacilityGraphAnnotation)
  .addNode('route_query_scope', routeQueryScopeNode)
  .addNode('collect_m1_energy', collectM1EnergyNode)
  .addNode('collect_m2_maintenance', collectM2MaintenanceNode)
  .addNode('collect_m3_occupancy_security', collectM3OccupancySecurityNode)
  .addNode('collect_m4_cost_executive', collectM4CostExecutiveNode)
  .addNode('analyze_and_recommend', analyzeAndRecommendNode)
  .addEdge(START, 'route_query_scope')
  .addEdge('route_query_scope', 'collect_m1_energy')
  .addEdge('collect_m1_energy', 'collect_m2_maintenance')
  .addEdge('collect_m2_maintenance', 'collect_m3_occupancy_security')
  .addEdge('collect_m3_occupancy_security', 'collect_m4_cost_executive')
  .addEdge('collect_m4_cost_executive', 'analyze_and_recommend')
  .addEdge('analyze_and_recommend', END)
  .compile();

export async function runFacilityAnalystGraph(input: {
  question: string;
  history?: { role: 'user' | 'assistant'; content: string }[];
  snapshot: BackendTelemetrySnapshot;
  answerMode?: AiAnswerMode;
}): Promise<{
  answer: string;
  suggestions: AiOptimizationSuggestion[];
  trace: LangGraphTraceStep[];
  modelUsed: string;
}> {
  const answerMode = normalizeAiAnswerMode(input.answerMode ?? input.snapshot.answerMode);
  const result = await compiledWorkflow.invoke({
    question: input.question,
    history: input.history || [],
    snapshot: input.snapshot,
    answerMode,
  });

  return {
    answer: result.answer,
    suggestions: result.suggestions,
    trace: result.trace,
    modelUsed: result.modelUsed || 'connected-langgraph-offline',
  };
}

// ============================================================================
// 2. Unified Compatibility Wrapper for /api/m4/analyze
//    Routes through the exact same ONE cross-module LangGraph assistant above.
// ============================================================================

export async function runCostOptimizationGraph(input: {
  question: string;
  facility_id?: string;
  history?: { role: 'user' | 'assistant'; content: string }[];
  answerMode?: AiAnswerMode;
}): Promise<M4AnalyzeResponse> {
  const scope = normalizeM4FacilityScope(input.facility_id);
  const overview = getCostExecutiveOverview(scope);
  const kpiContext: M4AnalyzeKpiContext = {
    facility_id: scope,
    total_monthly_budget_usd: overview.kpis.total_monthly_budget_usd,
    total_actual_spend_usd: overview.kpis.total_actual_spend_usd,
    total_monthly_savings_usd: overview.kpis.total_monthly_savings_usd,
    reclaimable_vendor_usd: overview.kpis.reclaimable_vendor_usd,
    cross_agent_roi_pct: overview.kpis.cross_agent_roi_pct,
    composite_facility_health_score: overview.kpis.composite_facility_health_score,
  };

  const unifiedSnapshot: BackendTelemetrySnapshot = {
    answerMode: normalizeAiAnswerMode(input.answerMode),
    facilityScope: scope,
    activeSiteId: scope,
    timestamp: new Date().toISOString(),
    sites: [],
    sensors: [],
    pendingAgentTitles: [],
  };

  const result = await runFacilityAnalystGraph({
    question: input.question,
    history: input.history || [],
    snapshot: unifiedSnapshot,
    answerMode: input.answerMode,
  });

  return {
    answer: result.answer,
    suggestions: result.suggestions,
    trace: result.trace,
    kpi_context: kpiContext,
    model_used: result.modelUsed,
  };
}

// ============================================================================
// 3. Milestone 4 5-Node Cross-Agent Orchestration Graph
// ============================================================================

interface EnergySignalState {
  total_kwh: number;
  peak_kw: number;
  avg_efficiency_score: number;
  anomalies_count: number;
  pending_recs_count: number;
  monthly_energy_savings_usd: number;
}

interface MaintenanceSignalState {
  composite_score: number;
  health_tier: string;
  assets_monitored: number;
  critical_count: number;
  warning_count: number;
  open_work_orders: number;
  downtime_avoided_hours: number;
  monthly_savings_inr: number;
}

interface OccupancySecuritySignalState {
  occupancy_rate_pct: number;
  total_occupancy: number;
  total_capacity: number;
  underutilized_zones_count: number;
  overcrowded_zones_count: number;
  open_security_events_count: number;
  triggered_rules: string[];
  top_underutilized_zone: string | null;
}

interface CostVendorSignalState {
  total_budget_usd: number;
  total_actual_usd: number;
  total_projected_eom_usd: number;
  budget_variance_pct: number;
  total_ai_savings_usd: number;
  underutilized_vendors_count: number;
  reclaimable_vendor_usd: number;
  pending_recs: M4CostRecommendation[];
  correlations: M4CrossAgentCorrelation[];
  composite_health_score: number;
}

const OrchestrationGraphAnnotation = Annotation.Root({
  facilityId: Annotation<string>({
    reducer: (_left, right) => right,
    default: () => 'ALL',
  }),
  triggerAgent: Annotation<M4AgentCode>({
    reducer: (_left, right) => right,
    default: () => 'M4',
  }),
  focus: Annotation<string>({
    reducer: (_left, right) => right,
    default: () => '',
  }),
  energySignals: Annotation<EnergySignalState>({
    reducer: (_left, right) => right,
  }),
  maintenanceSignals: Annotation<MaintenanceSignalState>({
    reducer: (_left, right) => right,
  }),
  occupancySignals: Annotation<OccupancySecuritySignalState>({
    reducer: (_left, right) => right,
  }),
  costVendorSignals: Annotation<CostVendorSignalState>({
    reducer: (_left, right) => right,
  }),
  orchestrationResult: Annotation<M4OrchestrateResponse>({
    reducer: (_left, right) => right,
  }),
  trace: Annotation<LangGraphTraceStep[]>({
    reducer: (left, right) => left.concat(right),
    default: () => [],
  }),
});

type OrchestrationGraphState = typeof OrchestrationGraphAnnotation.State;

async function collectEnergySignalsNode(state: OrchestrationGraphState) {
  const started = Date.now();
  const facIds = state.facilityId === 'ALL' ? ['FAC-001', 'FAC-002', 'FAC-003'] : [state.facilityId];

  let benchmarkMap = new Map<string, number>();
  try {
    const bm = getPortfolioBenchmark();
    benchmarkMap = new Map(bm.buildings.map((b) => [b.facility_id, b.peak_kw]));
  } catch {
    benchmarkMap = new Map();
  }

  let totalKwh = 0;
  let peakKw = 0;
  let effSum = 0;
  let anomaliesCount = 0;
  let pendingRecsCount = 0;
  let savingsUsd = 0;

  for (const facId of facIds) {
    try {
      const kpis = getSummaryKpis(facId, 7);
      const anomalies = detectEnergyAnomalies(facId);
      const recs = getEnergyRecommendations(facId);
      totalKwh += kpis.total_energy_kwh;
      peakKw = Math.max(peakKw, benchmarkMap.get(facId) ?? 310);
      effSum += kpis.efficiency_score_pct;
      anomaliesCount += anomalies.detected.length;
      pendingRecsCount += recs.filter((r) => r.status === 'PENDING').length;
      savingsUsd += kpis.cost_savings_usd;
    } catch {
      totalKwh += 22500;
      peakKw = Math.max(peakKw, 310);
      effSum += 84;
      anomaliesCount += 2;
      pendingRecsCount += 2;
      savingsUsd += 380;
    }
  }

  const avgEff = Math.round(effSum / Math.max(1, facIds.length));
  const energySignals: EnergySignalState = {
    total_kwh: Math.round(totalKwh),
    peak_kw: Math.round(peakKw),
    avg_efficiency_score: avgEff,
    anomalies_count: anomaliesCount,
    pending_recs_count: pendingRecsCount,
    monthly_energy_savings_usd: Math.round(savingsUsd),
  };

  const durationMs = Math.max(4, Date.now() - started);
  return {
    energySignals,
    trace: [
      {
        nodeId: 'collect_energy_signals',
        label: '1. Energy Agent',
        durationMs,
        summary: `${energySignals.total_kwh.toLocaleString()} kWh (7d), peak ${energySignals.peak_kw} kW, ${energySignals.avg_efficiency_score}% efficiency, ${energySignals.anomalies_count} alerts, ${energySignals.pending_recs_count} tips`,
      },
    ],
  };
}

async function collectMaintenanceSignalsNode(state: OrchestrationGraphState) {
  const started = Date.now();
  const kpis = getMaintenanceKpis(state.facilityId);
  const forecast = getPredictiveHealthForecast(state.facilityId);
  const workOrders = listWorkOrders(state.facilityId);
  const openWos = workOrders.filter((w) => w.status !== 'Resolved').length;

  const maintenanceSignals: MaintenanceSignalState = {
    composite_score: Math.round(forecast.composite_score),
    health_tier: forecast.health_tier,
    assets_monitored: kpis.assets_monitored,
    critical_count: kpis.health_distribution.critical_count,
    warning_count: kpis.health_distribution.warning_count,
    open_work_orders: openWos,
    downtime_avoided_hours: kpis.total_downtime_avoided_hours,
    monthly_savings_inr: kpis.estimated_monthly_savings_inr,
  };

  const durationMs = Math.max(4, Date.now() - started);
  return {
    maintenanceSignals,
    trace: [
      {
        nodeId: 'collect_maintenance_signals',
        label: '2. Maintenance Agent',
        durationMs,
        summary: `Health ${maintenanceSignals.composite_score}/100, ${maintenanceSignals.critical_count} urgent / ${maintenanceSignals.warning_count} watch, ${maintenanceSignals.open_work_orders} open repairs, ${maintenanceSignals.downtime_avoided_hours}h downtime saved`,
      },
    ],
  };
}

async function collectOccupancySecuritySignalsNode(state: OrchestrationGraphState) {
  const started = Date.now();
  const m3 = getOccupancySecurityOverview(state.facilityId);
  const underutilized = m3.zones.filter((z) => z.category !== 'Parking Areas' && z.utilization_pct < 60);
  const triggeredRules = m3.security_rules
    .filter((r) => r.status === 'Triggered')
    .map((r) => `${r.rule_code}:${r.rule_name}`);

  const occupancySignals: OccupancySecuritySignalState = {
    occupancy_rate_pct: m3.kpis.occupancy_rate_pct,
    total_occupancy: m3.kpis.total_occupancy,
    total_capacity: m3.kpis.total_capacity,
    underutilized_zones_count: underutilized.length,
    overcrowded_zones_count: m3.kpis.overcrowded_zones_count,
    open_security_events_count: m3.kpis.open_security_events_count,
    triggered_rules: triggeredRules,
    top_underutilized_zone: underutilized[0]?.zone_name || null,
  };

  const durationMs = Math.max(4, Date.now() - started);
  return {
    occupancySignals,
    trace: [
      {
        nodeId: 'collect_occupancy_security_signals',
        label: '3. Occupancy & Security',
        durationMs,
        summary: `${occupancySignals.occupancy_rate_pct}% full, ${occupancySignals.underutilized_zones_count} quiet area(s), ${occupancySignals.open_security_events_count} open alerts, ${triggeredRules.length} rule alert(s)`,
      },
    ],
  };
}

async function optimizeCostAndVendorsNode(state: OrchestrationGraphState) {
  const started = Date.now();
  const overview = getCostExecutiveOverview(state.facilityId);
  const analytics = getExecutiveAnalytics(state.facilityId);
  const pendingRecs = listCostRecommendations(state.facilityId, 'Pending');
  const vendors = listVendorContracts(state.facilityId);
  const underusedVendors = vendors.filter((v) => v.utilization_pct < 70);

  const costVendorSignals: CostVendorSignalState = {
    total_budget_usd: overview.kpis.total_monthly_budget_usd,
    total_actual_usd: overview.kpis.total_actual_spend_usd,
    total_projected_eom_usd: overview.kpis.total_projected_eom_usd,
    budget_variance_pct: overview.kpis.budget_variance_pct,
    total_ai_savings_usd: overview.kpis.total_monthly_savings_usd,
    underutilized_vendors_count: underusedVendors.length,
    reclaimable_vendor_usd: overview.kpis.reclaimable_vendor_usd,
    pending_recs: pendingRecs,
    correlations: analytics.cross_agent_correlations,
    composite_health_score: analytics.facility_health_score,
  };

  const durationMs = Math.max(4, Date.now() - started);
  return {
    costVendorSignals,
    trace: [
      {
        nodeId: 'optimize_cost_and_vendors',
        label: '4. Cost Optimization',
        durationMs,
        summary: `${costVendorSignals.budget_variance_pct}% vs budget, ${costVendorSignals.underutilized_vendors_count} underused vendor(s) (₹${costVendorSignals.reclaimable_vendor_usd.toLocaleString('en-IN')}/mo unused), ${pendingRecs.length} open saving plan(s)`,
      },
    ],
  };
}

async function synthesizeExecutiveOrchestrationNode(state: OrchestrationGraphState) {
  const started = Date.now();
  const scope = state.facilityId;
  const trigger = state.triggerAgent;
  const focus = state.focus?.trim();
  const { energySignals, maintenanceSignals, occupancySignals, costVendorSignals } = state;

  const correlations = costVendorSignals.correlations;
  const leadCorrelation = correlations[0];

  const defaultPlaybookName =
    trigger === 'M1'
      ? 'Lower Peak Power & Cooling Costs'
      : trigger === 'M2'
      ? 'Fix Machines Early to Prevent Breakdowns'
      : trigger === 'M3'
      ? 'Turn Down Cooling in Quiet Rooms'
      : 'Balance Budgets & Trim Unused Vendor Fees';

  const playbookName = focus
    ? `${defaultPlaybookName} (${focus.slice(0, 48)})`
    : leadCorrelation?.recommended_playbook || defaultPlaybookName;

  const collaboratingSet = new Set<M4AgentCode>([trigger, 'M4']);
  if (leadCorrelation) {
    for (const a of leadCorrelation.source_agents) collaboratingSet.add(a);
  } else {
    collaboratingSet.add('M1');
    collaboratingSet.add('M2');
    collaboratingSet.add('M3');
  }
  const collaboratingAgents = Array.from(collaboratingSet).join(' → ');

  const estimatedRealizedUsd = Math.round(
    Math.max(
      240,
      (leadCorrelation?.estimated_monthly_impact_usd ?? 950) * 0.35 +
        (costVendorSignals.reclaimable_vendor_usd > 0 ? 180 : 90)
    )
  );

  let actionSummary =
    `Checked all 4 systems for ${getShortBuildingLabel(scope)} (Overall Score ${costVendorSignals.composite_health_score}/100): ` +
    `Energy (${energySignals.avg_efficiency_score}% efficiency, ${energySignals.peak_kw} kW peak), ` +
    `Repairs (${maintenanceSignals.composite_score}/100 health, ${maintenanceSignals.open_work_orders} open tasks), ` +
    `Rooms & Security (${occupancySignals.occupancy_rate_pct}% full, ${occupancySignals.open_security_events_count} open alerts), ` +
    `Budget (₹${costVendorSignals.total_ai_savings_usd.toLocaleString('en-IN')}/mo saved, ₹${costVendorSignals.reclaimable_vendor_usd.toLocaleString('en-IN')}/mo unused vendor spend).` +
    (focus ? ` Focus: ${focus}.` : '');
  let modelUsed = 'deterministic-offline-orchestrator';

  const ai = getOptionalGeminiClient();
  if (ai) {
    const prompt = `
Write a short, 2-sentence plain-English summary of what this all-systems check found for ${getScopeLabel(scope)}.
Started From: ${trigger}
Focus: ${focus || 'Save money and keep buildings running smoothly'}
Overall Building Score: ${costVendorSignals.composite_health_score}/100
Energy Intelligence & Monitoring: ${energySignals.total_kwh} kWh (7d), peak ${energySignals.peak_kw} kW, efficiency ${energySignals.avg_efficiency_score}%, ${energySignals.anomalies_count} alerts
Predictive Maintenance System: health ${maintenanceSignals.composite_score}/100 (${maintenanceSignals.health_tier}), ${maintenanceSignals.critical_count} urgent, ${maintenanceSignals.open_work_orders} open tasks
Occupancy & Security Intelligence: ${occupancySignals.occupancy_rate_pct}% full, ${occupancySignals.underutilized_zones_count} quiet areas, ${occupancySignals.open_security_events_count} open alerts
Cost Optimization & Enterprise: ${costVendorSignals.budget_variance_pct}% vs budget, ₹${costVendorSignals.total_ai_savings_usd.toLocaleString('en-IN')}/mo saved, ₹${costVendorSignals.reclaimable_vendor_usd.toLocaleString('en-IN')}/mo unused vendor spend
Top Linked Issue: ${leadCorrelation?.title || 'Coordinate power, repairs, rooms, and budget'}
`.trim();

    try {
      const { result: response, modelUsed: geminiModel } = await withGeminiFallback((model) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            ...(model === 'gemini-4-hydrogen'
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
            systemInstruction:
              'Write in simple, everyday English with no technical or finance jargon (call buildings Building A, Building B, or Building C — never FAC-001/002/003), and write all money amounts in Indian Rupees (₹), never dollars ($) or USD. Return strict JSON with action_summary (2 short, clear sentences naming the key numbers and savings across Energy, Repairs, Rooms & Security, and Budget).',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                action_summary: { type: Type.STRING },
              },
              required: ['action_summary'],
            },
          },
        })
      );
      const parsed = JSON.parse((response.text ?? '{}').trim()) as { action_summary?: string };
      if (typeof parsed.action_summary === 'string' && parsed.action_summary.trim()) {
        actionSummary = parsed.action_summary.trim();
        modelUsed = geminiModel;
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Gemini unavailable';
      console.info(`[CrossAgentOrchestration] Using deterministic summary (${reason}).`);
    }
  }

  const persistedEvent = recordOrchestrationEvent({
    facility_id: scope,
    playbook_name: playbookName,
    trigger_agent: trigger,
    collaborating_agents: collaboratingAgents,
    action_summary: actionSummary,
    savings_realized_usd: estimatedRealizedUsd,
    status: 'Completed',
  });

  const allRecs =
    costVendorSignals.pending_recs.length > 0
      ? costVendorSignals.pending_recs
      : listCostRecommendations(scope);

  const durationMs = Math.max(4, Date.now() - started);
  const finalStep: LangGraphTraceStep = {
    nodeId: 'synthesize_executive_orchestration',
    label: '5. Combine Results',
    durationMs,
    summary: `Saved ${persistedEvent.event_id} (Overall Score ${costVendorSignals.composite_health_score}/100, +₹${estimatedRealizedUsd.toLocaleString('en-IN')}/mo)`,
  };

  const orchestrationResult: M4OrchestrateResponse = {
    status: 'completed',
    facility_id: scope,
    orchestration_event: persistedEvent,
    cross_agent_insights: correlations,
    recommendations: allRecs.slice(0, 5),
    trace: [...state.trace, finalStep],
    model_used: modelUsed,
  };

  return {
    orchestrationResult,
    trace: [finalStep],
  };
}

const compiledOrchestrationWorkflow = new StateGraph(OrchestrationGraphAnnotation)
  .addNode('collect_energy_signals', collectEnergySignalsNode)
  .addNode('collect_maintenance_signals', collectMaintenanceSignalsNode)
  .addNode('collect_occupancy_security_signals', collectOccupancySecuritySignalsNode)
  .addNode('optimize_cost_and_vendors', optimizeCostAndVendorsNode)
  .addNode('synthesize_executive_orchestration', synthesizeExecutiveOrchestrationNode)
  .addEdge(START, 'collect_energy_signals')
  .addEdge('collect_energy_signals', 'collect_maintenance_signals')
  .addEdge('collect_maintenance_signals', 'collect_occupancy_security_signals')
  .addEdge('collect_occupancy_security_signals', 'optimize_cost_and_vendors')
  .addEdge('optimize_cost_and_vendors', 'synthesize_executive_orchestration')
  .addEdge('synthesize_executive_orchestration', END)
  .compile();

export async function runCrossAgentOrchestrationGraph(input: {
  facility_id?: string;
  trigger_agent?: M4AgentCode;
  focus?: string;
}): Promise<M4OrchestrateResponse> {
  const scope = normalizeM4FacilityScope(input.facility_id);
  const triggerAgent: M4AgentCode = input.trigger_agent ?? 'M4';

  if (!VALID_AGENT_CODES.includes(triggerAgent)) {
    throw new Error(
      `Invalid trigger_agent '${String(input.trigger_agent)}'. Expected one of: M1, M2, M3, M4.`
    );
  }

  const result = await compiledOrchestrationWorkflow.invoke({
    facilityId: scope,
    triggerAgent,
    focus: input.focus || '',
  });

  return result.orchestrationResult;
}
