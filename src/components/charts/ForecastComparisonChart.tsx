import { useState } from 'react';

export interface ForecastSeriesPoint {
  label: string;
  baseline: number;
  optimized: number;
}

interface ForecastComparisonChartProps {
  data: ForecastSeriesPoint[];
  unit: string;
  accentColor: string;
  tintColor: string;
}

export function ForecastComparisonChart({
  data,
  unit,
  accentColor,
  tintColor,
}: ForecastComparisonChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 760;
  const height = 250;
  const padLeft = 56;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(...data.map((d) => Math.max(d.baseline, d.optimized))) * 1.12 || 100;
  const xAt = (idx: number) => padLeft + (idx / (data.length - 1)) * plotW;
  const yAt = (val: number) => padTop + plotH - (val / maxVal) * plotH;

  const basePath = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(d.baseline).toFixed(1)}`)
    .join(' ');
  const optPath = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(d.optimized).toFixed(1)}`)
    .join(' ');

  const savingsRibbon = `${optPath} ${[...data]
    .reverse()
    .map((d, revIdx) => {
      const origIdx = data.length - 1 - revIdx;
      return `L ${xAt(origIdx).toFixed(1)} ${yAt(d.baseline).toFixed(1)}`;
    })
    .join(' ')} Z`;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(maxVal * t));
  const hovered = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="relative w-full select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[250px] overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {yTicks.map((tick) => {
          const y = yAt(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#E2E8F0"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-[#64748B] font-mono text-[10px]"
              >
                {tick >= 1000 ? `${(tick / 1000).toFixed(1)}k` : tick}
              </text>
            </g>
          );
        })}

        {data.map((d, i) =>
          i % Math.ceil(data.length / 8) === 0 || i === data.length - 1 ? (
            <text
              key={d.label}
              x={xAt(i)}
              y={height - 8}
              textAnchor="middle"
              className="fill-[#64748B] font-mono text-[10px]"
            >
              {d.label}
            </text>
          ) : null
        )}

        <path d={savingsRibbon} fill={tintColor} opacity="0.85" />
        <path
          d={basePath}
          fill="none"
          stroke="#94A3B8"
          strokeWidth="1.6"
          strokeDasharray="5 4"
        />
        <path d={optPath} fill="none" stroke={accentColor} strokeWidth="2.4" />

        {hoverIdx !== null && (
          <line
            x1={xAt(hoverIdx)}
            y1={padTop}
            x2={xAt(hoverIdx)}
            y2={padTop + plotH}
            stroke="#CBD5E1"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        )}

        {data.map((d, i) => (
          <g key={d.label}>
            {hoverIdx === i && (
              <>
                <circle
                  cx={xAt(i)}
                  cy={yAt(d.baseline)}
                  r="3.5"
                  fill="#94A3B8"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
                <circle
                  cx={xAt(i)}
                  cy={yAt(d.optimized)}
                  r="4.5"
                  fill={accentColor}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
              </>
            )}
            <rect
              x={xAt(i) - plotW / data.length / 2}
              y={padTop}
              width={plotW / data.length}
              height={plotH}
              fill="transparent"
              className="cursor-crosshair"
              onMouseEnter={() => setHoverIdx(i)}
            />
          </g>
        ))}
      </svg>

      {hovered && hoverIdx !== null && (
        <div
          className="pointer-events-none absolute top-2 z-10 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 shadow-lg text-[11px]"
          style={{
            left: hoverIdx > data.length / 2 ? 'auto' : `${(hoverIdx / data.length) * 68 + 8}%`,
            right:
              hoverIdx > data.length / 2
                ? `${((data.length - 1 - hoverIdx) / data.length) * 68 + 6}%`
                : 'auto',
          }}
        >
          <div className="font-mono font-semibold text-[#0F172A] mb-1">{hovered.label}</div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#64748B]">Baseline</span>
            <span className="font-mono text-[#64748B] tabular-nums">
              {hovered.baseline.toLocaleString()} {unit}
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#64748B]">Autonomous Model</span>
            <span className="font-mono font-semibold tabular-nums" style={{ color: accentColor }}>
              {hovered.optimized.toLocaleString()} {unit}
            </span>
          </div>
          <div className="mt-1 pt-1 border-t border-[#E2E8F0] flex items-center justify-between gap-4">
            <span className="text-[#065F46]">Net Reduction</span>
            <span className="font-mono font-semibold text-[#10B981] tabular-nums">
              -{(hovered.baseline - hovered.optimized).toLocaleString()} {unit}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
