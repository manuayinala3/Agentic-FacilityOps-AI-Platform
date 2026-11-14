import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useFacilitySimulation } from '../../context/FacilitySimulationContext';
import { UnitInputStepper } from '../ui/UnitInputStepper';

export function SetpointOverrideModal() {
  const {
    editingActionId,
    setEditingActionId,
    agentActions,
    modifyAgentAction,
    sites,
  } = useFacilitySimulation();

  const action = agentActions.find((a) => a.id === editingActionId) || null;
  const [numericVal, setNumericVal] = useState<number>(0);
  const [boolVal, setBoolVal] = useState<boolean>(true);

  useEffect(() => {
    if (!action) return;
    if (typeof action.recommendedValue === 'boolean') {
      setBoolVal(action.recommendedValue);
    } else {
      setNumericVal(action.recommendedValue);
    }
  }, [action]);

  if (!action) return null;

  const site = sites.find((s) => s.id === action.siteId);
  const isBoolean = typeof action.recommendedValue === 'boolean';

  const handleConfirm = () => {
    modifyAgentAction(action.id, isBoolean ? boolVal : numericVal);
    setEditingActionId(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/25 backdrop-blur-[3px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="override-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#CBD5E1] bg-white shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-4">
          <div>
            <div className="font-mono text-[11px] font-medium text-[#6D28D9]">
              {action.equipmentTag} · {site?.name}
            </div>
            <h2
              id="override-modal-title"
              className="mt-1 font-display text-[17px] font-semibold text-[#0F172A]"
            >
              Modify Autonomous Setpoint
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setEditingActionId(null)}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-lg bg-[#FAF5FF] border border-[#E9D5FF] p-3.5 text-[12px] text-[#434655] leading-relaxed">
            <div className="font-mono text-[11px] font-medium text-[#6D28D9] mb-1">
              AGENT RECOMMENDATION · CONFIDENCE {action.confidencePct}%
            </div>
            {action.rationale}
          </div>

          {isBoolean ? (
            <div className="flex items-center justify-between p-3.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]">
              <div>
                <div className="text-[13px] font-medium text-[#0F172A]">
                  Peak Load Throttling Mode
                </div>
                <div className="text-[11px] text-[#64748B]">
                  Current state: {action.currentValue ? 'Active' : 'Off'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBoolVal((v) => !v)}
                className={`h-7 w-12 rounded-full p-0.5 transition-colors ${
                  boolVal ? 'bg-[#2563EB]' : 'bg-[#CBD5E1]'
                }`}
                aria-pressed={boolVal}
              >
                <span
                  className={`block h-6 w-6 rounded-full bg-white shadow transition-transform ${
                    boolVal ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          ) : (
            <UnitInputStepper
              label="Target Register Value"
              value={numericVal}
              unit={action.unit}
              min={action.minAllowed ?? 0}
              max={action.maxAllowed ?? 1000}
              step={action.step ?? 1}
              onChange={setNumericVal}
              helperText={`Current baseline: ${action.currentValue} ${action.unit} · Agent target: ${action.recommendedValue} ${action.unit}`}
            />
          )}

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <div className="text-[11px] text-[#64748B]">Projected Power Delta</div>
              <div className="mt-0.5 font-mono text-[15px] font-semibold text-[#10B981] tabular-nums">
                -{action.projectedSavingsKw} kW
              </div>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <div className="text-[11px] text-[#64748B]">Annual Carbon Offset</div>
              <div className="mt-0.5 font-mono text-[15px] font-semibold text-[#0F172A] tabular-nums">
                {action.projectedCarbonTco2Yr} tCO2e
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setEditingActionId(null)}
            className="h-9 px-4 rounded-lg border border-[#E2E8F0] bg-white text-[13px] font-medium text-[#0F172A] hover:bg-[#F8FAFC] transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium transition-colors"
          >
            Apply Modified Setpoint
          </button>
        </div>
      </div>
    </div>
  );
}
