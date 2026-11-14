import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import type {
  AiOptimizationSuggestion,
  LangGraphTraceStep,
  TelemetrySnapshotPayload,
} from '../types/facility';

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
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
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

async function withGeminiFallback<T>(
  fn: (model: string) => Promise<T>,
  models: string[] = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']
): Promise<{ result: T; modelUsed: string }> {
  let lastError: unknown;
  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const result = await fn(model);
        return { result, modelUsed: model };
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isTransient = msg.includes('503') || msg.includes('429') || msg.includes('UNAVAILABLE');
        if (!isTransient) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, 450 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

async function collectTelemetryNode(state: FacilityGraphState) {
  const started = Date.now();
  const { snapshot } = state;

  const targetSites =
    snapshot.activeSiteId === 'all'
      ? snapshot.sites
      : snapshot.sites.filter((s) => s.id === snapshot.activeSiteId);

  const sitesSorted = [...targetSites].sort((a, b) => b.livePowerKw - a.livePowerKw);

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
    .filter((s) => s.subsystem === 'Electricity')
    .sort((a, b) => b.value - a.value);

  const faultsAndThrottles = snapshot.sensors.filter(
    (s) => s.state === 'Fault Detected' || s.state === 'Load Throttling'
  );

  // Estimate 480V 3-phase current draw (I = P_kW * 1000 / (sqrt(3) * 480 * 0.92PF))
  const toAmps480V = (kw: number) => Math.round((kw * 1000) / (1.732 * 480 * 0.92));

  const consumerLines = [
    'Campuses ranked by electrical power & estimated 480V 3-phase current:',
    ...sitesSorted.map((s) => {
      const deltaPct = (((s.livePowerKw - s.basePowerKw) / (s.basePowerKw || 1)) * 100).toFixed(1);
      return `- ${s.name} (${s.shortCode}): ${s.livePowerKw} kW (~${toAmps480V(
        s.livePowerKw
      )} A @ 480V), Baseline ${s.basePowerKw} kW (${
        Number(deltaPct) > 0 ? `+${deltaPct}%` : `${deltaPct}%`
      }), Occ ${s.occupancyPct}%, Outside ${s.outsideTempC}°C, CHW ${s.setpoints.chilledWaterTempC}°C, Duct ${s.setpoints.staticDuctPressurePa} Pa, Damper ${s.setpoints.economizerDamperPct}%, PeakThrottle=${s.setpoints.peakThrottleActive}`;
    }),
    '',
    'Top running chiller compressors by electrical draw:',
    ...allChillers.slice(0, 5).map(
      (c) =>
        `- ${c.campus} ${c.tag} (${c.name}): ${c.powerKw} kW (~${toAmps480V(
          c.powerKw
        )} A), ${c.loadPct}% load, COP ${c.cop}`
    ),
    '',
    'Primary electrical bus meters:',
    ...topElecSensors.map(
      (s) =>
        `- ${s.register} (${s.name}): ${s.value} ${s.unit} (~${toAmps480V(
          s.value
        )} A), delta ${s.deltaPct > 0 ? `+${s.deltaPct}%` : `${s.deltaPct}%`}, state=${s.state}`
    ),
  ].join('\n');

  const anomalyLines =
    faultsAndThrottles.length > 0
      ? faultsAndThrottles
          .map(
            (f) =>
              `- [${f.state}] ${f.register} ${f.name}: ${f.value} ${f.unit} (delta ${f.deltaPct}%). ${
                f.diagnosticNote || ''
              }`
          )
          .join('\n')
      : 'No active sensor faults or load throttling alerts.';

  const topSite = sitesSorted[0];
  const durationMs = Math.max(4, Date.now() - started);

  return {
    rankedConsumersSummary: consumerLines,
    activeAnomaliesSummary: anomalyLines,
    trace: [
      {
        nodeId: 'collectTelemetry',
        label: 'Telemetry Collector',
        durationMs,
        summary: topSite
          ? `Ranked ${sitesSorted.length} site(s); peak load at ${topSite.name} (${topSite.livePowerKw} kW) · ${faultsAndThrottles.length} alert(s)`
          : 'Collected live register telemetry',
      },
    ],
  };
}

async function analyzeLoadAndAnomaliesNode(state: FacilityGraphState) {
  const started = Date.now();
  const ai = getGeminiClient();

  const recentTurns = state.history
    .slice(-4)
    .map((m) => `${m.role === 'user' ? 'Engineer' : 'Analyst'}: ${m.content}`)
    .join('\n');

  const prompt = `
Active Scope: ${state.snapshot.activeSiteId === 'all' ? 'All 4 Campuses' : state.snapshot.activeSiteId}
Snapshot Timestamp: ${state.snapshot.timestamp}

=== RANKED ELECTRICAL & THERMAL TELEMETRY ===
${state.rankedConsumersSummary}

=== ACTIVE ANOMALIES & LOAD THROTTLING ===
${state.activeAnomaliesSummary}

=== QUEUED AGENT RECOMMENDATIONS ===
${state.snapshot.pendingAgentTitles.length ? state.snapshot.pendingAgentTitles.join('; ') : 'None'}

${recentTurns ? `=== CONVERSATION HISTORY ===\n${recentTurns}\n` : ''}
Engineer Question: "${state.question}"
`.trim();

  const { result: response, modelUsed } = await withGeminiFallback((model) =>
    ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        ...(model === 'gemini-4-hydrogen'
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : {}),
        systemInstruction:
          'You are a friendly, helpful AI Building Helper for Building A. Always write in simple, clear, everyday English that anyone can understand without engineering jargon. Avoid heavy technical words like "hysteresis", "telemetry register", "tariff arbitrage", or "Z-Score". Explain what is happening in plain words using exact numbers from the data (kW, %, °C, and area names like Zone B or Chiller #1/#2). Keep answers short with easy-to-read bullet points under 160 words. Never claim you already changed a setting.',
      },
    })
  );

  const answerText =
    response.text?.trim() ||
    'Unable to synthesize a telemetry response at this time. Please retry your query.';
  const durationMs = Date.now() - started;

  return {
    answer: answerText,
    trace: [
      {
        nodeId: 'analyzeLoadAndAnomalies',
        label: 'Load & Anomaly Analyzer',
        durationMs,
        summary: `Diagnosed peak current/kW distribution and active register anomalies via ${modelUsed}`,
      },
    ],
  };
}

async function generateSuggestionsNode(state: FacilityGraphState) {
  const started = Date.now();
  const ai = getGeminiClient();

  const prompt = `
Based on this live facility telemetry and the engineer's question, generate 2 to 3 actionable, READ-ONLY optimization suggestions.

Engineer Question: "${state.question}"
Diagnostic Findings: "${state.answer}"

Telemetry Context:
${state.rankedConsumersSummary}
${state.activeAnomaliesSummary}
`.trim();

  const { result: response } = await withGeminiFallback((model) =>
    ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        ...(model === 'gemini-4-hydrogen'
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : {}),
        systemInstruction:
          'Generate 2 to 3 practical, easy-to-understand money-saving or repair suggestions in plain everyday English based on the building data. Avoid technical jargon. Return strict JSON matching the schema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Simple plain-English action title under 10 words' },
              campus: { type: Type.STRING, description: 'Area or room name' },
              equipmentTag: { type: Type.STRING, description: 'Simple machine or unit name' },
              rationale: {
                type: Type.STRING,
                description: '1-2 short sentences in plain everyday English explaining why this helps',
              },
              estimatedSavingsKw: {
                type: Type.NUMBER,
                description: 'Realistic estimated kW reduction',
              },
              estimatedCarbonTco2Yr: {
                type: Type.NUMBER,
                description: 'Estimated annual tCO2e abatement',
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
              'priority',
            ],
          },
        },
      },
    })
  );

  let parsed: Omit<AiOptimizationSuggestion, 'id'>[] = [];
  try {
    parsed = JSON.parse((response.text ?? '[]').trim());
  } catch {
    parsed = [];
  }

  const suggestions: AiOptimizationSuggestion[] = (Array.isArray(parsed) ? parsed : [])
    .slice(0, 3)
    .map((item, idx) => ({
      id: `sug-${Date.now()}-${idx}`,
      title: String(item.title || 'Optimize HVAC Setpoint'),
      campus: String(item.campus || 'Portfolio'),
      equipmentTag: String(item.equipmentTag || 'BMS-PLANT'),
      rationale: String(item.rationale || ''),
      estimatedSavingsKw: Number(item.estimatedSavingsKw) || 0,
      estimatedCarbonTco2Yr: Number(item.estimatedCarbonTco2Yr) || 0,
      priority:
        item.priority === 'High' || item.priority === 'Medium' || item.priority === 'Low'
          ? item.priority
          : 'Medium',
    }));

  const durationMs = Date.now() - started;

  return {
    suggestions,
    trace: [
      {
        nodeId: 'generateSuggestions',
        label: 'Optimization Recommender',
        durationMs,
        summary: `Synthesized ${suggestions.length} read-only optimization suggestion(s)`,
      },
    ],
  };
}

const compiledWorkflow = new StateGraph(FacilityGraphAnnotation)
  .addNode('collectTelemetry', collectTelemetryNode)
  .addNode('analyzeLoadAndAnomalies', analyzeLoadAndAnomaliesNode)
  .addNode('generateSuggestions', generateSuggestionsNode)
  .addEdge(START, 'collectTelemetry')
  .addEdge('collectTelemetry', 'analyzeLoadAndAnomalies')
  .addEdge('analyzeLoadAndAnomalies', 'generateSuggestions')
  .addEdge('generateSuggestions', END)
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
