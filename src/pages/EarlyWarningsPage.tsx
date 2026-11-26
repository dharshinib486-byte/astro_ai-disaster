import { Check } from 'lucide-react';
import { useState } from 'react';
import { DataStatusText, RiskLevelText } from '../components/StatusIndicator';
import { AlertRecord, HazardType, RiskLevel } from '../types/astro';

interface EarlyWarningsPageProps {
  alerts: AlertRecord[];
  onAcknowledge: (id: number) => Promise<void>;
}

export function EarlyWarningsPage({
  alerts,
  onAcknowledge,
}: EarlyWarningsPageProps) {
  const [categoryFilter, setCategoryFilter] = useState<'All' | HazardType>('All');
  const [riskFilter, setRiskFilter] = useState<'All' | RiskLevel>('All');

  const filtered = alerts.filter((a) => {
    if (categoryFilter !== 'All' && a.disasterType !== categoryFilter) return false;
    if (riskFilter !== 'All' && a.riskLevel !== riskFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <p className="font-mono text-xs text-amber-400">
            INTERNAL DECISION-SUPPORT NOTIFICATION SYSTEM
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-50 sm:text-3xl">
            Early Warning Alerts
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Generated automatically from ASTRO ML risk assessments and live API
            observations. Always cross-verify with official IMD, CWC, and NDMA bulletins.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-md bg-[#07090E] p-1">
            {(['All', 'Flood', 'Forest Fire', 'Cyclone'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  categoryFilter === cat
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-md bg-[#07090E] p-1">
            {(['All', 'High', 'Medium'] as const).map((rk) => (
              <button
                key={rk}
                type="button"
                onClick={() => setRiskFilter(rk)}
                className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  riskFilter === rk
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {rk}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-slate-800 bg-[#0A0E18] p-4 text-xs text-slate-300">
        <span className="font-mono font-semibold text-amber-300">
          ALERT GOVERNANCE NOTICE:{' '}
        </span>
        These notifications are internal AI risk estimates for hackathon decision-support
        demonstration. ASTRO does not issue public emergency broadcasts or life-critical
        evacuation directives.
      </div>

      <div className="space-y-3">
        {filtered.map((alert) => (
          <article
            key={alert.id}
            className="flex flex-col justify-between gap-4 rounded-lg border border-slate-800 bg-[#0D121D] p-5 sm:flex-row sm:items-start"
          >
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-display text-base font-semibold text-slate-100">
                  {alert.disasterType} · {alert.locationName}
                </span>
                <RiskLevelText level={alert.riskLevel} />
                <DataStatusText status={alert.dataStatus} />
              </div>

              <p className="text-xs leading-relaxed text-slate-300">
                {alert.explanation}
              </p>

              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-400">
                <span>Source: {alert.dataSource}</span>
                <span>·</span>
                <span>Observed: {alert.observedAt}</span>
                <span>·</span>
                <span>Official Authority: {alert.officialReference}</span>
              </div>
            </div>

            <div className="shrink-0">
              {alert.acknowledged ? (
                <span className="font-mono text-xs text-emerald-400">
                  ● ACKNOWLEDGED
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void onAcknowledge(alert.id)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded border border-slate-700 bg-[#07090E] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500 hover:text-cyan-300"
                >
                  <Check className="h-3.5 w-3.5" />
                  Acknowledge
                </button>
              )}
            </div>
          </article>
        ))}

        {filtered.length === 0 && (
          <div className="rounded-lg border border-slate-800 bg-[#0D121D] p-8 text-center text-xs text-slate-400">
            No Medium or High risk alerts currently match the selected filters. Sync live
            telemetry or run a Demo Scenario from the Command Center to test alert
            generation.
          </div>
        )}
      </div>
    </div>
  );
}
