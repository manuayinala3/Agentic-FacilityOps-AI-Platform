import { OperationalState } from '../../types/facility';

interface StatusBadgeProps {
  state: OperationalState;
  compact?: boolean;
}

const STATE_STYLES: Record<
  OperationalState,
  { bg: string; text: string; dot: string; label: string }
> = {
  'Autonomous Nominal': {
    bg: 'bg-[#ECFDF5]',
    text: 'text-[#065F46]',
    dot: 'bg-[#10B981]',
    label: 'Autonomous Nominal',
  },
  'Active Optimization': {
    bg: 'bg-[#EFF6FF]',
    text: 'text-[#1E40AF]',
    dot: 'bg-[#2563EB]',
    label: 'Active Optimization',
  },
  'Load Throttling': {
    bg: 'bg-[#FFFBEB]',
    text: 'text-[#92400E]',
    dot: 'bg-[#F59E0B]',
    label: 'Load Throttling',
  },
  'Fault Detected': {
    bg: 'bg-[#FFF1F2]',
    text: 'text-[#9F1239]',
    dot: 'bg-[#E11D48]',
    label: 'Fault Detected',
  },
};

export function StatusBadge({ state, compact = false }: StatusBadgeProps) {
  const cfg = STATE_STYLES[state];
  return (
    <span
      className={`inline-flex items-center gap-1.5 h-[22px] rounded-full px-2 font-mono text-[11px] font-medium whitespace-nowrap shrink-0 ${cfg.bg} ${cfg.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${cfg.dot}`} aria-hidden="true" />
      <span>{compact ? cfg.label.replace('Autonomous ', '') : cfg.label}</span>
    </span>
  );
}
