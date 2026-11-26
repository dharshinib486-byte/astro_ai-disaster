import { useState } from 'react';
import { ClassProbabilities, HourlyForecastPoint } from '../types/astro';

export function HourlyTelemetryChart({
  data,
  mode,
}: {
  data: HourlyForecastPoint[];
  mode: 'rain' | 'wind-pressure' | 'temp';
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="flex h-52 items-center justify-center rounded-lg border border-slate-800 bg-[#0A0E18] text-xs text-slate-400">
        Hourly meteorological series unavailable for this sector.
      </div>
    );
  }

  const width = 620;
  const height = 190;
  const padL = 42;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const values = data.map((d) =>
    mode === 'rain' ? d.rainMm : mode === 'wind-pressure' ? d.windSpeedKmh : d.temperatureC
  );
  const maxVal = Math.max(...values, mode === 'rain' ? 5 : 10);
  const minVal = mode === 'temp' ? Math.min(...values, 0) : 0;
  const span = Math.max(1, maxVal - minVal);

  const points = data.map((d, idx) => {
    const x = padL + (idx / Math.max(1, data.length - 1)) * plotW;
    const val = values[idx];
    const y = padT + plotH - ((val - minVal) / span) * plotH;
    return { x, y, val, point: d };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${
    padT + plotH
  } L ${points[0].x.toFixed(1)} ${padT + plotH} Z`;

  const strokeColor =
    mode === 'rain' ? '#06b6d4' : mode === 'wind-pressure' ? '#8b5cf6' : '#f59e0b';
  const fillColor =
    mode === 'rain'
      ? 'rgba(6, 182, 212, 0.14)'
      : mode === 'wind-pressure'
        ? 'rgba(139, 92, 246, 0.14)'
        : 'rgba(245, 158, 11, 0.14)';

  const unit = mode === 'rain' ? 'mm/h' : mode === 'wind-pressure' ? 'km/h' : '°C';
  const active = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className="rounded-lg border border-slate-800 bg-[#0A0E18] p-3">
      <div className="mb-2 flex items-center justify-between font-mono text-xs text-slate-400">
        <span>
          {mode === 'rain'
            ? 'HOURLY RAINFALL PROJECTION (mm/h)'
            : mode === 'wind-pressure'
              ? 'SURFACE WIND VELOCITY (km/h)'
              : 'AMBIENT TEMPERATURE CURVE (°C)'}
        </span>
        {active ? (
          <span className="text-cyan-300">
            {active.point.time.slice(11, 16)} UTC · {active.val.toFixed(1)} {unit} ·{' '}
            {active.point.pressureHpa} hPa
          </span>
        ) : (
          <span>Hover nodes for exact readout</span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {[0, 0.5, 1].map((frac) => {
          const y = padT + plotH * (1 - frac);
          const labelVal = minVal + span * frac;
          return (
            <g key={frac}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="rgba(148,163,184,0.12)"
                strokeWidth="1"
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-500 font-mono text-[10px]"
              >
                {labelVal.toFixed(1)}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill={fillColor} />
        <path d={linePath} fill="none" stroke={strokeColor} strokeWidth="2" />

        {points.map((p, idx) => (
          <g key={idx} onMouseEnter={() => setHoverIdx(idx)}>
            <circle
              cx={p.x}
              cy={p.y}
              r={hoverIdx === idx ? 4.5 : 2.5}
              fill={strokeColor}
              className="cursor-pointer transition-all"
            />
            {idx % 4 === 0 && (
              <text
                x={p.x}
                y={height - 6}
                textAnchor="middle"
                className="fill-slate-500 font-mono text-[9px]"
              >
                {p.point.time.slice(11, 16)}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

export function ProbabilityBarBreakdown({
  probabilities,
}: {
  probabilities: ClassProbabilities;
}) {
  const rows: Array<{ label: string; value: number; barClass: string }> = [
    { label: 'Low', value: probabilities.Low, barClass: 'bg-emerald-500' },
    { label: 'Medium', value: probabilities.Medium, barClass: 'bg-amber-500' },
    { label: 'High', value: probabilities.High, barClass: 'bg-rose-500' },
  ];

  return (
    <div className="space-y-2.5">
      {rows.map((row) => (
        <div key={row.label} className="space-y-1">
          <div className="flex justify-between font-mono text-xs text-slate-300">
            <span>{row.label} Class Probability</span>
            <span>{(row.value * 100).toFixed(1)}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-sm bg-slate-800/80">
            <div
              className={`h-full transition-all duration-200 ${row.barClass}`}
              style={{ width: `${Math.max(2, Math.round(row.value * 100))}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
