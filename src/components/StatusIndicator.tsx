import { DataStatus, RiskLevel } from '../types/astro';

export function DataStatusText({ status }: { status: DataStatus }) {
  const config: Record<DataStatus, { glyph: string; color: string }> = {
    LIVE: { glyph: '●', color: 'text-emerald-400' },
    'NEAR-REAL-TIME': { glyph: '◐', color: 'text-cyan-400' },
    HISTORICAL: { glyph: '◷', color: 'text-slate-300' },
    'DEMO DATA': { glyph: '◈', color: 'text-amber-400' },
    'API UNAVAILABLE': { glyph: '✖', color: 'text-rose-400' },
  };
  const item = config[status] ?? config['API UNAVAILABLE'];

  return (
    <span className={`inline-flex items-center gap-1.5 font-mono text-xs font-medium tracking-wide ${item.color}`}>
      <span aria-hidden="true">{item.glyph}</span>
      <span>{status}</span>
    </span>
  );
}

export function RiskLevelText({ level }: { level: RiskLevel }) {
  const config: Record<RiskLevel, { glyph: string; color: string; label: string }> = {
    Low: { glyph: '●', color: 'text-emerald-400', label: 'Low Risk' },
    Medium: { glyph: '▲', color: 'text-amber-400', label: 'Medium Risk' },
    High: { glyph: '✖', color: 'text-rose-400', label: 'High Risk' },
  };
  const item = config[level] ?? config.Low;

  return (
    <span className={`inline-flex items-center gap-1.5 font-mono text-xs font-semibold ${item.color}`}>
      <span aria-hidden="true">{item.glyph}</span>
      <span>{item.label}</span>
    </span>
  );
}
