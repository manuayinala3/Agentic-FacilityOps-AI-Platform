import { Minus, Plus } from 'lucide-react';

interface UnitInputStepperProps {
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step: number;
  onChange: (next: number) => void;
  helperText?: string;
}

export function UnitInputStepper({
  label,
  value,
  unit,
  min,
  max,
  step,
  onChange,
  helperText,
}: UnitInputStepperProps) {
  const decimals = step < 1 ? 1 : 0;

  const clampAndRound = (raw: number) => {
    const clamped = Math.min(max, Math.max(min, raw));
    return Number(clamped.toFixed(decimals));
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[12px] font-medium text-[#0F172A]">{label}</label>
        <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
          {min}–{max} {unit}
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onChange(clampAndRound(value - step))}
          disabled={value <= min}
          aria-label={`Decrease ${label}`}
          className="h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC] hover:border-[#CBD5E1] disabled:opacity-40 disabled:pointer-events-none transition-colors"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        <div className="relative flex-1 flex items-center h-9 rounded-lg border border-[#E2E8F0] bg-white focus-within:border-[#2563EB] focus-within:ring-[3px] focus-within:ring-[#2563EB]/15 transition-shadow overflow-hidden">
          <input
            type="number"
            value={value}
            min={min}
            max={max}
            step={step}
            onChange={(e) => {
              const parsed = parseFloat(e.target.value);
              if (!Number.isNaN(parsed)) {
                onChange(clampAndRound(parsed));
              }
            }}
            className="w-full h-full px-3 font-mono text-[13px] font-medium text-[#0F172A] tabular-nums bg-transparent focus:outline-none"
          />
          <span className="h-full px-2.5 inline-flex items-center bg-[#F8FAFC] border-l border-[#E2E8F0] font-mono text-[11px] font-medium text-[#64748B] shrink-0">
            {unit}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onChange(clampAndRound(value + step))}
          disabled={value >= max}
          aria-label={`Increase ${label}`}
          className="h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC] hover:border-[#CBD5E1] disabled:opacity-40 disabled:pointer-events-none transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {helperText && <p className="text-[11px] text-[#64748B]">{helperText}</p>}
    </div>
  );
}
