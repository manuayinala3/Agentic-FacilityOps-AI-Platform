import { useMemo, useState } from 'react';
import { TelemetryHistoryPoint } from '../../types/facility';

interface TelemetryAreaChartProps {
  data: TelemetryHistoryPoint[];
  scaleFactor?: number;
  livePowerKw: number;
}

export function TelemetryAreaChart({
  data,
  scaleFactor = 1,
  livePowerKw,
}: TelemetryAreaChartProps) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const scaledData = useMemo(() => {
    return data.map((point, idx) => {
      const isNow = idx === 5;
      return {
        label: point.label,
        powerKw: isNow ? livePowerKw : Math.round(point.powerKw * scaleFactor),
        baselineKw: Math.round(point.baselineKw * scaleFactor),
        thermalLoadKw: Math.round(point.thermalLoadKw * scaleFactor),
      };
    });
  }, [data, scaleFactor, livePowerKw]);

  const width = 760;
  const height = 240;
  const padLeft = 52;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxY = useMemo(() => {
    const highest = Math.max(...scaledData.map((d) => Math.max(d.baselineKw, d.powerKw)));
    return Math.ceil((highest * 1.12) / 500) * 500 || 2000;
  }, [scaledData]);

  const xAt = (idx: number) => padLeft + (idx / (scaledData.length - 1)) * plotW;
  const yAt = (val: number) => padTop + plotH - (val / maxY) * plotH;

  const powerPath = scaledData
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(d.powerKw).toFixed(1)}`)
    .join(' ');

  const areaPath = `${powerPath} L ${xAt(scaledData.length - 1).toFixed(1)} ${(
    padTop + plotH
  ).toFixed(1)} L ${xAt(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

  const baselinePath = scaledData
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(d.baselineKw).toFixed(1)}`)
    .join(' ');

  const thermalPath = scaledData
    .map(
      (d, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(d.thermalLoadKw).toFixed(1)}`
    )
    .join(' ');

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(maxY * t));
  const hovered = hoverIndex !== null ? scaledData[hoverIndex] : null;

  return (
    <div className="relative w-full select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[230px] overflow-visible"
        onMouseLeave={() => setHoverIndex(null)}
      >
        <defs>
          <linearGradient id="powerAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563EB" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#2563EB" stopOpacity="0.01" />
          </linearGradient>
        </defs>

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

        {scaledData.map((d, i) => (
          <text
            key={d.label}
            x={xAt(i)}
            y={height - 8}
            textAnchor="middle"
            className="fill-[#64748B] font-mono text-[10px]"
          >
            {d.label}
          </text>
        ))}

        <path d={areaPath} fill="url(#powerAreaGrad)" />

        <path
          d={baselinePath}
          fill="none"
          stroke="#94A3B8"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />

        <path d={thermalPath} fill="none" stroke="#F59E0B" strokeWidth="1.8" />

        <path d={powerPath} fill="none" stroke="#2563EB" strokeWidth="2.2" />

        {hoverIndex !== null && (
          <line
            x1={xAt(hoverIndex)}
            y1={padTop}
            x2={xAt(hoverIndex)}
            y2={padTop + plotH}
            stroke="#CBD5E1"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        )}

        {scaledData.map((d, i) => (
          <g key={d.label}>
            <circle
              cx={xAt(i)}
              cy={yAt(d.powerKw)}
              r={hoverIndex === i ? 4.5 : i === 5 ? 3.5 : 0}
              fill="#2563EB"
              stroke="#FFFFFF"
              strokeWidth="1.5"
            />
            <rect
              x={xAt(i) - plotW / scaledData.length / 2}
              y={padTop}
              width={plotW / scaledData.length}
              height={plotH}
              fill="transparent"
              className="cursor-crosshair"
              onMouseEnter={() => setHoverIndex(i)}
            />
          </g>
        ))}
      </svg>

      {hovered && hoverIndex !== null && (
        <div
          className="pointer-events-none absolute top-2 z-10 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 shadow-lg text-[11px]"
          style={{
            left: hoverIndex > scaledData.length / 2 ? 'auto' : `${(hoverIndex / 11) * 70 + 8}%`,
            right: hoverIndex > scaledData.length / 2 ? `${((11 - hoverIndex) / 11) * 70 + 6}%` : 'auto',
          }}
        >
          <div className="font-mono font-semibold text-[#0F172A] mb-1">{hovered.label} UTC-8</div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#64748B]">Autonomous Load</span>
            <span className="font-mono font-semibold text-[#2563EB] tabular-nums">
              {hovered.powerKw.toLocaleString()} kW
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#64748B]">Unoptimized Base</span>
            <span className="font-mono text-[#64748B] tabular-nums">
              {hovered.baselineKw.toLocaleString()} kW
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-[#64748B]">Thermal Chiller</span>
            <span className="font-mono text-[#D97706] tabular-nums">
              {hovered.thermalLoadKw.toLocaleString()} kW
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
