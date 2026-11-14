import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  INITIAL_AGENT_ACTIONS,
  INITIAL_AUDIT_LOG,
  INITIAL_SENSORS,
  INITIAL_SITES,
} from '../data/initialFacilityData';
import {
  AgentAction,
  AiAnalystTurn,
  AiOptimizationSuggestion,
  AuditEntry,
  CampusSite,
  LangGraphTraceStep,
  OperationalState,
  ScreenId,
  SensorPoint,
  SetpointTargetKey,
  SiteId,
  SiteSetpoints,
  TelemetrySnapshotPayload,
  ToastMessage,
} from '../types/facility';

interface FacilitySimulationContextValue {
  activeScreen: ScreenId;
  setActiveScreen: (screen: ScreenId) => void;
  activeSiteId: SiteId;
  setActiveSiteId: (siteId: SiteId) => void;
  isStreaming: boolean;
  toggleStreaming: () => void;
  lastTickTime: string;
  sites: CampusSite[];
  filteredSites: CampusSite[];
  sensors: SensorPoint[];
  filteredSensors: SensorPoint[];
  agentActions: AgentAction[];
  filteredAgentActions: AgentAction[];
  auditLog: AuditEntry[];
  filteredAuditLog: AuditEntry[];
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  approveAgentAction: (actionId: string) => void;
  modifyAgentAction: (actionId: string, customValue: number | boolean) => void;
  dismissAgentAction: (actionId: string) => void;
  revertAuditEntry: (auditId: string) => void;
  updateSiteSetpoint: (
    siteId: Exclude<SiteId, 'all'>,
    key: SetpointTargetKey,
    value: number | boolean,
    actor?: 'Autonomous Agent' | 'Facility Engineer'
  ) => void;
  toggleChillerLockout: (
    siteId: Exclude<SiteId, 'all'>,
    chillerId: string,
    reason: string
  ) => void;
  acknowledgeSensorFault: (sensorId: string) => void;
  resolveSensorFault: (sensorId: string) => void;
  triggerPortfolioPeakShed: () => void;
  resetSimulation: () => void;
  selectedSensorId: string | null;
  setSelectedSensorId: (id: string | null) => void;
  editingActionId: string | null;
  setEditingActionId: (id: string | null) => void;
  aiDrawerOpen: boolean;
  setAiDrawerOpen: (open: boolean) => void;
  aiTurns: AiAnalystTurn[];
  isAnalyzingAi: boolean;
  askFacilityAnalyst: (question: string, openDrawer?: boolean) => Promise<void>;
  clearAiTurns: () => void;
}

const FacilitySimulationContext = createContext<FacilitySimulationContextValue | null>(null);

function formatClock(date: Date): string {
  return date.toTimeString().slice(0, 8);
}

function formatSetpointVal(val: number | boolean, unit: string): string {
  if (typeof val === 'boolean') return val ? 'Active' : 'Off';
  return `${val}${unit}`;
}

function computeDerivedSiteMetrics(site: CampusSite, jitterSeed: number): CampusSite {
  const chwDelta = (site.setpoints.chilledWaterTempC - 6.5) * -42;
  const ductDelta = (site.setpoints.staticDuctPressurePa - 400) * 0.65;
  const econSaving =
    site.outsideTempC < 21 ? (site.setpoints.economizerDamperPct - 50) * -1.8 : 0;
  const throttleFactor = site.setpoints.peakThrottleActive ? 0.92 : 1.0;

  const activeChillers = site.chillers.filter((c) => c.status === 'Running');
  const lockedOutChillers = site.chillers.filter((c) => c.status === 'Locked Out');

  const rawPower =
    (site.basePowerKw + chwDelta + ductDelta + econSaving) * throttleFactor +
    Math.sin(jitterSeed) * 8.5;

  const livePowerKw = Math.max(420, Math.round(rawPower));
  const totalOnlineTons = activeChillers.reduce((acc, c) => acc + c.capacityTons, 0) || 1;
  const coolingLoadFactor = Math.min(0.96, Math.max(0.28, livePowerKw / (site.basePowerKw * 1.18)));

  const updatedChillers = site.chillers.map((chiller) => {
    if (chiller.status !== 'Running') {
      return {
        ...chiller,
        loadPct: 0,
        powerKw: chiller.status === 'Locked Out' ? 0 : 3,
        cop: 0,
        leavingWaterTempC: chiller.enteringWaterTempC,
      };
    }
    const share = chiller.capacityTons / totalOnlineTons;
    const loadPct = Math.min(
      98,
      Math.max(24, Math.round(coolingLoadFactor * 100 * (0.75 + share * 0.45)))
    );
    const copBase = 5.4 + (site.setpoints.chilledWaterTempC - 6.0) * 0.45;
    const cop = Number(Math.max(4.4, Math.min(7.8, copBase)).toFixed(1));
    const powerKw = Math.round((chiller.capacityTons * (loadPct / 100) * 3.517) / cop);
    return {
      ...chiller,
      loadPct,
      powerKw,
      cop,
      leavingWaterTempC: Number(site.setpoints.chilledWaterTempC.toFixed(1)),
    };
  });

  const updatedZones = site.ahuZones.map((zone) => {
    const vfdSpeedPct = Math.min(
      96,
      Math.max(28, Math.round((site.setpoints.staticDuctPressurePa / 480) * 82))
    );
    return {
      ...zone,
      staticPressurePa: site.setpoints.staticDuctPressurePa,
      vfdSpeedPct,
      supplyAirTempC: Number(
        (12.2 + (site.setpoints.chilledWaterTempC - 6.0) * 0.6).toFixed(1)
      ),
    };
  });

  let derivedState: OperationalState = site.state;
  if (lockedOutChillers.length > 0 && activeChillers.length === 0) {
    derivedState = 'Fault Detected';
  } else if (site.state !== 'Fault Detected') {
    if (site.setpoints.peakThrottleActive) {
      derivedState = 'Load Throttling';
    } else if (livePowerKw < site.basePowerKw * 0.96) {
      derivedState = 'Active Optimization';
    } else {
      derivedState = 'Autonomous Nominal';
    }
  }

  return {
    ...site,
    livePowerKw,
    chillers: updatedChillers,
    ahuZones: updatedZones,
    state: derivedState,
  };
}

export function FacilitySimulationProvider({ children }: { children: React.ReactNode }) {
  const [activeScreen, setActiveScreen] = useState<ScreenId>('overview');
  const [activeSiteId, setActiveSiteId] = useState<SiteId>('all');
  const [isStreaming, setIsStreaming] = useState<boolean>(true);
  const [tickCount, setTickCount] = useState<number>(1);
  const [lastTickTime, setLastTickTime] = useState<string>(() => formatClock(new Date()));

  const [sites, setSites] = useState<CampusSite[]>(INITIAL_SITES);
  const [sensors, setSensors] = useState<SensorPoint[]>(INITIAL_SENSORS);
  const [agentActions, setAgentActions] = useState<AgentAction[]>(INITIAL_AGENT_ACTIONS);
  const [auditLog, setAuditLog] = useState<AuditEntry[]>(INITIAL_AUDIT_LOG);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [selectedSensorId, setSelectedSensorId] = useState<string | null>(null);
  const [editingActionId, setEditingActionId] = useState<string | null>(null);
  const [aiDrawerOpen, setAiDrawerOpen] = useState<boolean>(false);
  const [aiTurns, setAiTurns] = useState<AiAnalystTurn[]>([]);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState<boolean>(false);

  const pushToast = useCallback(
    (title: string, detail: string, tone: ToastMessage['tone'] = 'info') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, title, detail, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    if (!isStreaming) return;

    const timer = setInterval(() => {
      const nowStr = formatClock(new Date());
      setLastTickTime(nowStr);
      setTickCount((c) => c + 1);

      setSites((prevSites) => {
        const nextSites = prevSites.map((s, idx) =>
          computeDerivedSiteMetrics(s, tickCount * 0.55 + idx * 1.4)
        );

        setSensors((prevSensors) =>
          prevSensors.map((sensor, sIdx) => {
            const parentSite = nextSites.find((st) => st.id === sensor.siteId);
            let targetVal = sensor.value;

            if (parentSite) {
              if (sensor.register === 'BAC-PA-1104' || sensor.register === 'BAC-AUS-1903') {
                targetVal = parentSite.setpoints.staticDuctPressurePa;
              } else if (sensor.register === 'BAC-PA-2088') {
                targetVal = parentSite.setpoints.chilledWaterTempC;
              } else if (sensor.register === 'BAC-MUC-1402') {
                targetVal = parentSite.setpoints.economizerDamperPct;
              } else if (sensor.subsystem === 'Electricity') {
                const siteRatio = parentSite.livePowerKw / parentSite.basePowerKw;
                targetVal = sensor.baselineValue * siteRatio;
              }
            }

            const jitterRange = sensor.unit === '°C' ? 0.06 : sensor.unit === 'ppm' ? 2.5 : 1.4;
            const noise = Math.sin(tickCount * 0.8 + sIdx * 1.9) * jitterRange;
            const nextVal = Number((targetVal + noise).toFixed(sensor.unit === '°C' ? 1 : 1));
            const nextDelta = Number(
              (((nextVal - sensor.baselineValue) / sensor.baselineValue) * 100).toFixed(1)
            );

            return {
              ...sensor,
              value: nextVal,
              deltaPct: nextDelta,
              lastUpdated: nowStr,
              history: [...sensor.history.slice(1), nextVal],
            };
          })
        );

        return nextSites;
      });
    }, 2000);

    return () => clearInterval(timer);
  }, [isStreaming, tickCount]);

  const toggleStreaming = useCallback(() => {
    setIsStreaming((prev) => !prev);
  }, []);

  const updateSiteSetpoint = useCallback(
    (
      siteId: Exclude<SiteId, 'all'>,
      key: SetpointTargetKey,
      value: number | boolean,
      actor: 'Autonomous Agent' | 'Facility Engineer' = 'Facility Engineer'
    ) => {
      const nowStr = formatClock(new Date());
      let previousValue: number | boolean = false;
      let siteName = '';
      let unit = '';

      if (key === 'chilledWaterTempC') unit = '°C';
      else if (key === 'staticDuctPressurePa') unit = ' Pa';
      else if (key === 'economizerDamperPct') unit = '%';

      setSites((prev) =>
        prev.map((site) => {
          if (site.id !== siteId) return site;
          siteName = site.name;
          previousValue = site.setpoints[key];
          const updated: CampusSite = {
            ...site,
            setpoints: {
              ...site.setpoints,
              [key]: value,
            } as SiteSetpoints,
          };
          return computeDerivedSiteMetrics(updated, tickCount);
        })
      );

      const labelMap: Record<SetpointTargetKey, string> = {
        chilledWaterTempC: 'Chilled Water Supply Reset',
        staticDuctPressurePa: 'Static Duct Pressure Target',
        economizerDamperPct: 'Economizer Outdoor Air Damper',
        peakThrottleActive: 'Peak Load Throttling Mode',
      };

      const entry: AuditEntry = {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        timestamp: nowStr,
        siteId,
        actor,
        actionTitle: `Updated ${labelMap[key]}`,
        equipmentTag: siteName ? `${siteId.toUpperCase()}-BMS` : siteId,
        registerDiff: `${formatSetpointVal(previousValue, unit)} → ${formatSetpointVal(value, unit)}`,
        outcome: actor === 'Autonomous Agent' ? 'Applied' : 'Modified',
        revertData: {
          targetKey: key,
          previousValue,
        },
      };

      setAuditLog((prev) => [entry, ...prev]);
      pushToast(
        `${labelMap[key]} Updated`,
        `${siteName || siteId}: ${formatSetpointVal(previousValue, unit)} → ${formatSetpointVal(value, unit)}`,
        'success'
      );
    },
    [pushToast, tickCount]
  );

  const approveAgentAction = useCallback(
    (actionId: string) => {
      const action = agentActions.find((a) => a.id === actionId);
      if (!action || action.status !== 'Pending') return;
      const nowStr = formatClock(new Date());

      setSites((prev) =>
        prev.map((site) => {
          if (site.id !== action.siteId) return site;
          const updated = {
            ...site,
            setpoints: {
              ...site.setpoints,
              [action.targetKey]: action.recommendedValue,
            },
          };
          return computeDerivedSiteMetrics(updated, tickCount);
        })
      );

      setAgentActions((prev) =>
        prev.map((a) =>
          a.id === actionId
            ? {
                ...a,
                status: 'Approved',
                resolvedAt: nowStr,
                appliedValue: action.recommendedValue,
              }
            : a
        )
      );

      const unitStr = action.unit === 'state' ? '' : action.unit === 'Pa' ? ' Pa' : action.unit;
      const entry: AuditEntry = {
        id: `aud-${Date.now()}`,
        timestamp: nowStr,
        siteId: action.siteId,
        actor: 'Autonomous Agent',
        actionTitle: action.title,
        equipmentTag: action.equipmentTag.split(' · ')[0],
        registerDiff: `${formatSetpointVal(action.currentValue, unitStr)} → ${formatSetpointVal(
          action.recommendedValue,
          unitStr
        )}`,
        outcome: 'Applied',
        revertData: {
          targetKey: action.targetKey,
          previousValue: action.currentValue,
          agentActionId: action.id,
        },
      };
      setAuditLog((prev) => [entry, ...prev]);
      pushToast(
        'Autonomous Action Applied',
        `${action.equipmentTag} · Est. -${action.projectedSavingsKw} kW`,
        'success'
      );
    },
    [agentActions, pushToast, tickCount]
  );

  const modifyAgentAction = useCallback(
    (actionId: string, customValue: number | boolean) => {
      const action = agentActions.find((a) => a.id === actionId);
      if (!action) return;
      const nowStr = formatClock(new Date());

      setSites((prev) =>
        prev.map((site) => {
          if (site.id !== action.siteId) return site;
          const updated = {
            ...site,
            setpoints: {
              ...site.setpoints,
              [action.targetKey]: customValue,
            },
          };
          return computeDerivedSiteMetrics(updated, tickCount);
        })
      );

      setAgentActions((prev) =>
        prev.map((a) =>
          a.id === actionId
            ? {
                ...a,
                status: 'Modified',
                resolvedAt: nowStr,
                appliedValue: customValue,
              }
            : a
        )
      );

      const unitStr = action.unit === 'state' ? '' : action.unit === 'Pa' ? ' Pa' : action.unit;
      const entry: AuditEntry = {
        id: `aud-${Date.now()}`,
        timestamp: nowStr,
        siteId: action.siteId,
        actor: 'Facility Engineer',
        actionTitle: `Modified Setpoint: ${action.title}`,
        equipmentTag: action.equipmentTag.split(' · ')[0],
        registerDiff: `${formatSetpointVal(action.currentValue, unitStr)} → ${formatSetpointVal(
          customValue,
          unitStr
        )}`,
        outcome: 'Modified',
        revertData: {
          targetKey: action.targetKey,
          previousValue: action.currentValue,
          agentActionId: action.id,
        },
      };
      setAuditLog((prev) => [entry, ...prev]);
      pushToast(
        'Setpoint Override Applied',
        `${action.equipmentTag} set to ${formatSetpointVal(customValue, unitStr)}`,
        'info'
      );
    },
    [agentActions, pushToast, tickCount]
  );

  const dismissAgentAction = useCallback(
    (actionId: string) => {
      const action = agentActions.find((a) => a.id === actionId);
      if (!action) return;
      const nowStr = formatClock(new Date());

      setAgentActions((prev) =>
        prev.map((a) => (a.id === actionId ? { ...a, status: 'Dismissed', resolvedAt: nowStr } : a))
      );

      const entry: AuditEntry = {
        id: `aud-${Date.now()}`,
        timestamp: nowStr,
        siteId: action.siteId,
        actor: 'Facility Engineer',
        actionTitle: `Dismissed: ${action.title}`,
        equipmentTag: action.equipmentTag.split(' · ')[0],
        registerDiff: 'No register change',
        outcome: 'Dismissed',
      };
      setAuditLog((prev) => [entry, ...prev]);
      pushToast('Recommendation Dismissed', action.equipmentTag, 'warning');
    },
    [agentActions, pushToast]
  );

  const revertAuditEntry = useCallback(
    (auditId: string) => {
      const entry = auditLog.find((e) => e.id === auditId);
      if (!entry || !entry.revertData) return;
      const { targetKey, previousValue, agentActionId } = entry.revertData;
      const nowStr = formatClock(new Date());

      setSites((prev) =>
        prev.map((site) => {
          if (site.id !== entry.siteId) return site;
          const updated = {
            ...site,
            setpoints: {
              ...site.setpoints,
              [targetKey]: previousValue,
            },
          };
          return computeDerivedSiteMetrics(updated, tickCount);
        })
      );

      if (agentActionId) {
        setAgentActions((prev) =>
          prev.map((a) =>
            a.id === agentActionId
              ? { ...a, status: 'Pending', resolvedAt: undefined, appliedValue: undefined }
              : a
          )
        );
      }

      setAuditLog((prev) =>
        prev.map((e) => (e.id === auditId ? { ...e, outcome: 'Reverted', revertData: undefined } : e))
      );
      setAuditLog((prev) => [
        {
          id: `aud-${Date.now()}`,
          timestamp: nowStr,
          siteId: entry.siteId,
          actor: 'Facility Engineer',
          actionTitle: `Reverted: ${entry.actionTitle}`,
          equipmentTag: entry.equipmentTag,
          registerDiff: `Restored ${String(previousValue)}`,
          outcome: 'Reverted',
        },
        ...prev,
      ]);

      pushToast('Setpoint Reverted', `${entry.equipmentTag} restored to baseline`, 'info');
    },
    [auditLog, pushToast, tickCount]
  );

  const toggleChillerLockout = useCallback(
    (siteId: Exclude<SiteId, 'all'>, chillerId: string, reason: string) => {
      const nowStr = formatClock(new Date());
      let chillerTag = '';
      let newStatus: 'Running' | 'Locked Out' = 'Locked Out';

      setSites((prev) =>
        prev.map((site) => {
          if (site.id !== siteId) return site;
          const updatedChillers = site.chillers.map((ch) => {
            if (ch.id !== chillerId) return ch;
            chillerTag = ch.tag;
            newStatus = ch.status === 'Locked Out' ? 'Running' : 'Locked Out';
            return { ...ch, status: newStatus };
          });
          return computeDerivedSiteMetrics({ ...site, chillers: updatedChillers }, tickCount);
        })
      );

      setAuditLog((prev) => [
        {
          id: `aud-${Date.now()}`,
          timestamp: nowStr,
          siteId,
          actor: 'Facility Engineer',
          actionTitle:
            newStatus === 'Locked Out'
              ? `Safety Lockout Engaged (${reason})`
              : 'Chiller Restored to Autonomous Staging',
          equipmentTag: chillerTag,
          registerDiff: newStatus === 'Locked Out' ? 'Online → Locked Out' : 'Locked Out → Running',
          outcome: 'Overridden',
        },
        ...prev,
      ]);

      pushToast(
        newStatus === 'Locked Out' ? 'Chiller Safety Lockout Engaged' : 'Chiller Restored Online',
        `${chillerTag} · Load redistributed across plant`,
        newStatus === 'Locked Out' ? 'danger' : 'success'
      );
    },
    [pushToast, tickCount]
  );

  const acknowledgeSensorFault = useCallback(
    (sensorId: string) => {
      const target = sensors.find((s) => s.id === sensorId);
      if (!target) return;
      setSensors((prev) =>
        prev.map((s) =>
          s.id === sensorId
            ? {
                ...s,
                state: 'Load Throttling',
                diagnosticNote: `${s.diagnosticNote || ''} [Acknowledged by operator at ${formatClock(
                  new Date()
                )}]`.trim(),
              }
            : s
        )
      );
      pushToast('Anomaly Acknowledged', `${target.register} assigned for dispatch`, 'warning');
    },
    [pushToast, sensors]
  );

  const resolveSensorFault = useCallback(
    (sensorId: string) => {
      const target = sensors.find((s) => s.id === sensorId);
      if (!target) return;
      const nowStr = formatClock(new Date());

      setSensors((prev) =>
        prev.map((s) =>
          s.id === sensorId
            ? {
                ...s,
                value: s.baselineValue,
                deltaPct: 0,
                state: 'Autonomous Nominal',
                history: [...s.history.slice(1), s.baselineValue],
                diagnosticNote: undefined,
                lastUpdated: nowStr,
              }
            : s
        )
      );

      setSites((prev) =>
        prev.map((site) =>
          site.id === target.siteId
            ? computeDerivedSiteMetrics({ ...site, state: 'Autonomous Nominal' }, tickCount)
            : site
        )
      );

      setAuditLog((prev) => [
        {
          id: `aud-${Date.now()}`,
          timestamp: nowStr,
          siteId: target.siteId,
          actor: 'Facility Engineer',
          actionTitle: `Cleared Anomaly & Recalibrated ${target.name}`,
          equipmentTag: target.register,
          registerDiff: `${target.value}${target.unit} → ${target.baselineValue}${target.unit}`,
          outcome: 'Cleared',
        },
        ...prev,
      ]);

      pushToast('Register Cleared', `${target.register} returned to Autonomous Nominal`, 'success');
    },
    [pushToast, sensors, tickCount]
  );

  const triggerPortfolioPeakShed = useCallback(() => {
    const nowStr = formatClock(new Date());
    setSites((prev) =>
      prev.map((site) =>
        computeDerivedSiteMetrics(
          {
            ...site,
            setpoints: {
              ...site.setpoints,
              peakThrottleActive: true,
              staticDuctPressurePa: Math.max(320, site.setpoints.staticDuctPressurePa - 35),
            },
          },
          tickCount
        )
      )
    );
    setAuditLog((prev) => [
      {
        id: `aud-${Date.now()}`,
        timestamp: nowStr,
        siteId: activeSiteId === 'all' ? 'palo-alto' : activeSiteId,
        actor: 'Facility Engineer',
        actionTitle: 'Portfolio Demand-Response Peak Shed Engaged',
        equipmentTag: 'GLOBAL-DR-BUS',
        registerDiff: 'All Active Zones → -35 Pa & Peak Throttle On',
        outcome: 'Overridden',
      },
      ...prev,
    ]);
    pushToast(
      'Demand-Response Peak Shed Engaged',
      'Non-critical HVAC duct pressures trimmed by 35 Pa across active campuses',
      'warning'
    );
  }, [activeSiteId, pushToast, tickCount]);

  const resetSimulation = useCallback(() => {
    setSites(INITIAL_SITES);
    setSensors(INITIAL_SENSORS);
    setAgentActions(INITIAL_AGENT_ACTIONS);
    setAuditLog(INITIAL_AUDIT_LOG);
    pushToast('Baseline Restored', 'All campus setpoints and telemetry reset', 'info');
  }, [pushToast]);

  const clearAiTurns = useCallback(() => {
    setAiTurns([]);
  }, []);

  const askFacilityAnalyst = useCallback(
    async (question: string, openDrawer = false) => {
      const trimmed = question.trim();
      if (!trimmed || isAnalyzingAi) return;

      if (openDrawer) {
        setAiDrawerOpen(true);
      }

      const userTurn: AiAnalystTurn = {
        id: `turn-u-${Date.now()}`,
        role: 'user',
        content: trimmed,
        timestamp: formatClock(new Date()),
      };

      const historyPayload = aiTurns.slice(-4).map((t) => ({
        role: t.role,
        content: t.content,
      }));

      setAiTurns((prev) => [...prev, userTurn]);
      setIsAnalyzingAi(true);

      const snapshot: TelemetrySnapshotPayload = {
        activeSiteId,
        timestamp: lastTickTime,
        sites: sites.map((s) => ({
          id: s.id,
          name: s.name,
          shortCode: s.shortCode,
          occupancyPct: s.occupancyPct,
          livePowerKw: s.livePowerKw,
          basePowerKw: s.basePowerKw,
          waterReclaimPct: s.waterReclaimPct,
          outsideTempC: s.outsideTempC,
          state: s.state,
          setpoints: s.setpoints,
          chillers: s.chillers.map((c) => ({
            name: c.name,
            tag: c.tag,
            loadPct: c.loadPct,
            powerKw: c.powerKw,
            cop: c.cop,
            status: c.status,
          })),
        })),
        sensors: sensors.map((sen) => ({
          register: sen.register,
          siteId: sen.siteId,
          name: sen.name,
          subsystem: sen.subsystem,
          value: sen.value,
          unit: sen.unit,
          deltaPct: sen.deltaPct,
          state: sen.state,
          diagnosticNote: sen.diagnosticNote,
        })),
        pendingAgentTitles: agentActions
          .filter((a) => a.status === 'Pending')
          .map((a) => `${a.equipmentTag}: ${a.title}`),
      };

      try {
        const res = await fetch('/api/agent/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: trimmed,
            history: historyPayload,
            snapshot,
          }),
        });

        const data = (await res.json()) as {
          answer?: string;
          suggestions?: AiOptimizationSuggestion[];
          trace?: LangGraphTraceStep[];
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || `Request failed with status ${res.status}`);
        }

        const assistantTurn: AiAnalystTurn = {
          id: `turn-a-${Date.now()}`,
          role: 'assistant',
          content: data.answer || 'Analysis completed.',
          timestamp: formatClock(new Date()),
          trace: data.trace || [],
          suggestions: data.suggestions || [],
        };

        setAiTurns((prev) => [...prev, assistantTurn]);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to reach LangGraph facility analyst.';
        const errorTurn: AiAnalystTurn = {
          id: `turn-e-${Date.now()}`,
          role: 'assistant',
          content: message,
          timestamp: formatClock(new Date()),
          error: message,
        };
        setAiTurns((prev) => [...prev, errorTurn]);
        pushToast('AI Analyst Error', message, 'danger');
      } finally {
        setIsAnalyzingAi(false);
      }
    },
    [activeSiteId, agentActions, aiTurns, isAnalyzingAi, lastTickTime, pushToast, sensors, sites]
  );

  const filteredSites = useMemo(
    () => (activeSiteId === 'all' ? sites : sites.filter((s) => s.id === activeSiteId)),
    [activeSiteId, sites]
  );

  const filteredSensors = useMemo(
    () => (activeSiteId === 'all' ? sensors : sensors.filter((s) => s.siteId === activeSiteId)),
    [activeSiteId, sensors]
  );

  const filteredAgentActions = useMemo(
    () =>
      activeSiteId === 'all'
        ? agentActions
        : agentActions.filter((a) => a.siteId === activeSiteId),
    [activeSiteId, agentActions]
  );

  const filteredAuditLog = useMemo(
    () => (activeSiteId === 'all' ? auditLog : auditLog.filter((e) => e.siteId === activeSiteId)),
    [activeSiteId, auditLog]
  );

  const value: FacilitySimulationContextValue = {
    activeScreen,
    setActiveScreen,
    activeSiteId,
    setActiveSiteId,
    isStreaming,
    toggleStreaming,
    lastTickTime,
    sites,
    filteredSites,
    sensors,
    filteredSensors,
    agentActions,
    filteredAgentActions,
    auditLog,
    filteredAuditLog,
    toasts,
    dismissToast,
    approveAgentAction,
    modifyAgentAction,
    dismissAgentAction,
    revertAuditEntry,
    updateSiteSetpoint,
    toggleChillerLockout,
    acknowledgeSensorFault,
    resolveSensorFault,
    triggerPortfolioPeakShed,
    resetSimulation,
    selectedSensorId,
    setSelectedSensorId,
    editingActionId,
    setEditingActionId,
    aiDrawerOpen,
    setAiDrawerOpen,
    aiTurns,
    isAnalyzingAi,
    askFacilityAnalyst,
    clearAiTurns,
  };

  return (
    <FacilitySimulationContext.Provider value={value}>
      {children}
    </FacilitySimulationContext.Provider>
  );
}

export function useFacilitySimulation(): FacilitySimulationContextValue {
  const ctx = useContext(FacilitySimulationContext);
  if (!ctx) {
    throw new Error('useFacilitySimulation must be used inside FacilitySimulationProvider');
  }
  return ctx;
}
