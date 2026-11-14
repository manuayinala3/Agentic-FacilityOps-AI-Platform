import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { EmergencyOverrideModal } from '../components/modals/EmergencyOverrideModal';
import { StatusBadge } from '../components/ui/StatusBadge';
import { UnitInputStepper } from '../components/ui/UnitInputStepper';
import { useFacilitySimulation } from '../context/FacilitySimulationContext';
import { ChillerUnit, SiteId } from '../types/facility';

export function HvacThermalView() {
  const {
    sites,
    activeSiteId,
    updateSiteSetpoint,
    toggleChillerLockout,
  } = useFacilitySimulation();

  const [focusedPlantId, setFocusedPlantId] = useState<Exclude<SiteId, 'all'>>('palo-alto');
  const [lockoutTarget, setLockoutTarget] = useState<{
    siteId: Exclude<SiteId, 'all'>;
    siteName: string;
    chiller: ChillerUnit;
  } | null>(null);

  useEffect(() => {
    if (activeSiteId !== 'all') {
      setFocusedPlantId(activeSiteId);
    }
  }, [activeSiteId]);

  const plantSite = sites.find((s) => s.id === focusedPlantId) || sites[0];
  const runningChillers = plantSite.chillers.filter((c) => c.status === 'Running');
  const plantKw = plantSite.chillers.reduce((acc, c) => acc + c.powerKw, 0);
  const avgCop =
    runningChillers.reduce((acc, c) => acc + c.cop, 0) / (runningChillers.length || 1);

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[24px] font-semibold tracking-tight text-[#0F172A]">
            HVAC Thermal Dynamics & Chiller Staging
          </h1>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            Adjust primary chilled-water headers, AHU duct pressure, and compressor safety lockouts
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#E2E8F0]/60">
          {sites.map((site) => (
            <button
              key={site.id}
              type="button"
              onClick={() => setFocusedPlantId(site.id)}
              className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                plantSite.id === site.id
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {site.name}
            </button>
          ))}
        </div>
      </div>

      {/* Main 12-Col Split: Schematic + Chiller Cards (7 cols) + Parameter Steppers (5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-7 space-y-5">
          {/* Interactive Chiller Plant Loop Schematic */}
          <section className="surface-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
                  Primary Chilled Water & Air-Handling Loop
                </h2>
                <p className="text-[12px] text-[#64748B]">
                  {plantSite.name} · Ambient {plantSite.outsideTempC}°C · Plant Draw{' '}
                  <span className="font-mono font-medium text-[#0F172A]">{plantKw} kW</span>
                </p>
              </div>
              <StatusBadge state={plantSite.state} />
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 overflow-x-auto">
              <svg viewBox="0 0 680 210" className="w-full min-w-[540px] h-[200px]">
                {/* Supply & Return Hydraulic Pipes */}
                <path
                  d="M 165 65 L 300 65"
                  stroke="#0D9488"
                  strokeWidth="3"
                  strokeDasharray="6 6"
                  className={runningChillers.length > 0 ? 'animate-flow-line' : ''}
                />
                <path
                  d="M 300 145 L 165 145"
                  stroke="#F59E0B"
                  strokeWidth="3"
                  strokeDasharray="6 6"
                  className={runningChillers.length > 0 ? 'animate-flow-line' : ''}
                />
                <path
                  d="M 410 105 L 515 105"
                  stroke="#2563EB"
                  strokeWidth="3"
                  strokeDasharray="6 6"
                  className={runningChillers.length > 0 ? 'animate-flow-line' : ''}
                />

                {/* Chiller Bank Block */}
                <rect
                  x="16"
                  y="24"
                  width="150"
                  height="162"
                  rx="10"
                  fill="#FFFFFF"
                  stroke="#CBD5E1"
                />
                <text
                  x="28"
                  y="45"
                  className="fill-[#0F172A] font-display text-[12px] font-semibold"
                >
                  Chiller Plant
                </text>
                <text x="28" y="62" className="fill-[#64748B] font-mono text-[10px]">
                  {runningChillers.length}/{plantSite.chillers.length} ONLINE
                </text>
                <text x="28" y="102" className="fill-[#0D9488] font-mono text-[18px] font-semibold">
                  {avgCop.toFixed(1)} COP
                </text>
                <text x="28" y="122" className="fill-[#64748B] font-mono text-[10px]">
                  LWT {plantSite.setpoints.chilledWaterTempC.toFixed(1)}°C
                </text>
                <text x="28" y="168" className="fill-[#0F172A] font-mono text-[12px] font-semibold">
                  {plantKw} kW DRAW
                </text>

                {/* Primary Header & Economizer */}
                <rect
                  x="275"
                  y="36"
                  width="140"
                  height="138"
                  rx="10"
                  fill="#EFF6FF"
                  stroke="#BFDBFE"
                />
                <text
                  x="288"
                  y="58"
                  className="fill-[#0F172A] font-display text-[12px] font-semibold"
                >
                  CHW Header
                </text>
                <text x="288" y="84" className="fill-[#1E40AF] font-mono text-[13px] font-semibold">
                  {plantSite.setpoints.chilledWaterTempC.toFixed(1)}°C Supply
                </text>
                <text x="288" y="110" className="fill-[#434655] font-mono text-[11px]">
                  Econ: {plantSite.setpoints.economizerDamperPct}% OA
                </text>
                <text x="288" y="136" className="fill-[#434655] font-mono text-[11px]">
                  {plantSite.setpoints.peakThrottleActive ? 'DR THROTTLE ON' : 'NORMAL FLOW'}
                </text>

                {/* AHU Zone Supply */}
                <rect
                  x="512"
                  y="24"
                  width="152"
                  height="162"
                  rx="10"
                  fill="#FFFFFF"
                  stroke="#CBD5E1"
                />
                <text
                  x="524"
                  y="45"
                  className="fill-[#0F172A] font-display text-[12px] font-semibold"
                >
                  AHU Distribution
                </text>
                <text x="524" y="64" className="fill-[#64748B] font-mono text-[10px]">
                  {plantSite.ahuZones.length} ACTIVE AIR HANDLERS
                </text>
                <text x="524" y="102" className="fill-[#2563EB] font-mono text-[18px] font-semibold">
                  {plantSite.setpoints.staticDuctPressurePa} Pa
                </text>
                <text x="524" y="122" className="fill-[#64748B] font-mono text-[10px]">
                  VFD {plantSite.ahuZones[0]?.vfdSpeedPct ?? 65}% SPEED
                </text>
                <text x="524" y="168" className="fill-[#0F172A] font-mono text-[12px] font-semibold">
                  SAT {plantSite.ahuZones[0]?.supplyAirTempC.toFixed(1) ?? '13.5'}°C
                </text>
              </svg>
            </div>
          </section>

          {/* Per-Chiller Staging Cards */}
          <section className="space-y-3">
            <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
              Chiller Unit Staging & Safety Overrides
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {plantSite.chillers.map((chiller) => {
                const isLocked = chiller.status === 'Locked Out';
                const isRunning = chiller.status === 'Running';
                return (
                  <div
                    key={chiller.id}
                    className={`surface-card rounded-xl p-4 space-y-3 ${
                      isLocked ? 'bg-[#FFF1F2]/50 border-[#FECDD3]' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-[11px] text-[#64748B]">
                          {chiller.tag} · {chiller.capacityTons} Tons
                        </div>
                        <div className="text-[14px] font-semibold text-[#0F172A]">
                          {chiller.name}
                        </div>
                      </div>
                      <span
                        className={`h-[22px] px-2 rounded-full inline-flex items-center font-mono text-[11px] font-medium ${
                          isRunning
                            ? 'bg-[#ECFDF5] text-[#065F46]'
                            : isLocked
                            ? 'bg-[#FFF1F2] text-[#9F1239]'
                            : 'bg-[#F1F5F9] text-[#64748B]'
                        }`}
                      >
                        {chiller.status}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#64748B]">Compressor Load</span>
                        <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                          {chiller.loadPct}% · {chiller.powerKw} kW
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            chiller.loadPct > 85
                              ? 'bg-[#F59E0B]'
                              : isRunning
                              ? 'bg-[#2563EB]'
                              : 'bg-[#CBD5E1]'
                          }`}
                          style={{ width: `${chiller.loadPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1 text-[11px] text-[#64748B]">
                      <span className="font-mono tabular-nums">
                        COP {chiller.cop > 0 ? chiller.cop.toFixed(1) : '—'} · LWT{' '}
                        {chiller.leavingWaterTempC.toFixed(1)}°C
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setLockoutTarget({
                            siteId: plantSite.id,
                            siteName: plantSite.name,
                            chiller,
                          })
                        }
                        className={`h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                          isLocked
                            ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                            : 'border border-[#FECDD3] bg-white hover:bg-[#FFF1F2] text-[#E11D48]'
                        }`}
                      >
                        {isLocked ? (
                          <>
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Restore Online</span>
                          </>
                        ) : (
                          <>
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>Safety Lockout</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Column: Live Parameter Steppers */}
        <section className="xl:col-span-5 surface-card rounded-2xl p-5 space-y-5">
          <div>
            <h2 className="font-display text-[15px] font-semibold text-[#0F172A]">
              Live Plant Setpoint Controls
            </h2>
            <p className="text-[12px] text-[#64748B]">
              Direct BMS register adjustments immediately propagate to {plantSite.name} telemetry
            </p>
          </div>

          <UnitInputStepper
            label="Chilled Water Supply Temperature"
            value={plantSite.setpoints.chilledWaterTempC}
            unit="°C"
            min={5.5}
            max={8.5}
            step={0.1}
            onChange={(val) => updateSiteSetpoint(plantSite.id, 'chilledWaterTempC', val)}
            helperText="Higher supply temperature improves chiller COP when latent humidity stays nominal."
          />

          <UnitInputStepper
            label="AHU Static Duct Pressure"
            value={plantSite.setpoints.staticDuctPressurePa}
            unit="Pa"
            min={240}
            max={460}
            step={5}
            onChange={(val) => updateSiteSetpoint(plantSite.id, 'staticDuctPressurePa', val)}
            helperText="Trimming static pressure cuts supply fan cubic power consumption."
          />

          <UnitInputStepper
            label="Economizer Outdoor Air Damper"
            value={plantSite.setpoints.economizerDamperPct}
            unit="%"
            min={15}
            max={100}
            step={2}
            onChange={(val) => updateSiteSetpoint(plantSite.id, 'economizerDamperPct', val)}
            helperText={`Current ambient outside temperature at ${plantSite.name}: ${plantSite.outsideTempC}°C.`}
          />

          <div className="pt-2 border-t border-[#E2E8F0]">
            <div className="flex items-center justify-between p-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]">
              <div>
                <div className="text-[13px] font-semibold text-[#0F172A]">
                  Peak Demand Throttling
                </div>
                <div className="text-[11px] text-[#64748B]">
                  Shaves 8% non-critical thermal & plug load
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateSiteSetpoint(
                    plantSite.id,
                    'peakThrottleActive',
                    !plantSite.setpoints.peakThrottleActive
                  )
                }
                aria-pressed={plantSite.setpoints.peakThrottleActive}
                className={`h-7 w-12 rounded-full p-0.5 transition-colors shrink-0 ${
                  plantSite.setpoints.peakThrottleActive ? 'bg-[#F59E0B]' : 'bg-[#CBD5E1]'
                }`}
              >
                <span
                  className={`block h-6 w-6 rounded-full bg-white shadow transition-transform ${
                    plantSite.setpoints.peakThrottleActive ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
            <div className="text-[12px] font-semibold text-[#0F172A]">Active AHU Zones</div>
            <div className="divide-y divide-[#E2E8F0]">
              {plantSite.ahuZones.map((zone) => (
                <div key={zone.id} className="py-2 flex items-center justify-between text-[12px]">
                  <div>
                    <div className="font-medium text-[#0F172A]">{zone.name}</div>
                    <div className="text-[11px] text-[#64748B]">
                      {zone.building} · {zone.occupancyPct}% occ
                    </div>
                  </div>
                  <div className="text-right font-mono text-[11px] text-[#0F172A] tabular-nums">
                    <div>{zone.staticPressurePa} Pa</div>
                    <div className="text-[#64748B]">VFD {zone.vfdSpeedPct}%</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      <EmergencyOverrideModal
        target={lockoutTarget}
        onClose={() => setLockoutTarget(null)}
        onConfirm={toggleChillerLockout}
      />
    </div>
  );
}
