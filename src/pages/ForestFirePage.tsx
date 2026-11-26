import { Download } from 'lucide-react';
import { InteractiveDisasterMap } from '../components/InteractiveDisasterMap';
import {
  buildPayloadFromSnapshot,
  downloadAstroPdfReport,
} from '../components/PdfReportService';
import { DataStatusText, RiskLevelText } from '../components/StatusIndicator';
import {
  HourlyTelemetryChart,
  ProbabilityBarBreakdown,
} from '../components/TelemetryCharts';
import { IntegratedTelemetrySnapshot, MLModelSummary } from '../types/astro';

interface ForestFirePageProps {
  snapshot: IntegratedTelemetrySnapshot | null;
  modelSummary?: MLModelSummary;
  onSaveReport: (category: string) => Promise<void>;
}

export function ForestFirePage({
  snapshot,
  modelSummary,
  onSaveReport,
}: ForestFirePageProps) {
  if (!snapshot) {
    return (
      <div className="rounded-lg border border-slate-800 bg-[#0D121D] p-6 text-sm text-slate-300">
        Syncing satellite fire observations...
      </div>
    );
  }

  const pred = snapshot.predictions.fire;

  const handleDownloadPdf = async () => {
    downloadAstroPdfReport(buildPayloadFromSnapshot(snapshot, 'Forest Fire'));
    await onSaveReport('Forest Fire');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <p className="font-mono text-xs text-amber-400">
            THERMAL &amp; FIRE WEATHER MODULE · {snapshot.location.name.toUpperCase()}
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-50 sm:text-3xl">
            Forest Fire Detection &amp; Danger Classification
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-400">
            <DataStatusText status={snapshot.fire.status} />
            <span>·</span>
            <span className="font-mono">Observed: {snapshot.fire.observedAt}</span>
            <span>·</span>
            <span>{snapshot.fire.firmsMessage}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownloadPdf}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400"
        >
          <Download className="h-3.5 w-3.5" />
          Download Fire PDF Report
        </button>
      </div>

      {/* Explicit Distinction: Satellite Observations vs AI Predicted Danger */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-slate-800 bg-[#0D121D] p-5">
          <p className="font-mono text-xs text-orange-400">
            1. SATELLITE-OBSERVED ACTIVE FIRE HOTSPOTS
          </p>
          <div className="mt-2 flex items-baseline justify-between">
            <p className="font-mono text-3xl font-bold text-slate-100">
              {snapshot.fire.nearbyHotspotsCount}
              <span className="ml-2 text-xs font-normal text-slate-400">
                within 250 km ({snapshot.fire.globalFireEventsCount} global EONET)
              </span>
            </p>
            <DataStatusText status={snapshot.fire.status} />
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Direct thermal/wildfire detections sourced from {snapshot.fire.source}.
          </p>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0D121D] p-5">
          <p className="font-mono text-xs text-cyan-400">
            2. AI-PREDICTED FIRE WEATHER RISK (ML MODEL)
          </p>
          <div className="mt-2 flex items-center justify-between">
            <RiskLevelText level={pred.riskLevel} />
            <span className="font-mono text-xs text-slate-300">
              Confidence {(pred.confidence * 100).toFixed(1)}% · Temp{' '}
              {snapshot.weather.temperatureC ?? '--'}°C · RH{' '}
              {snapshot.weather.humidityPct ?? '--'}%
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Estimated ignition/spread danger from ambient temperature, humidity, wind,
            and dryness — distinct from confirmed active combustion.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <HourlyTelemetryChart data={snapshot.weather.hourlyForecast} mode="temp" />
        </div>

        <div className="space-y-4 rounded-lg border border-slate-800 bg-[#0D121D] p-5 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Fire Danger Probabilities
            </h2>
            <span className="font-mono text-xs text-slate-400">
              {modelSummary ? `Val Acc ${(modelSummary.evaluation.accuracy * 100).toFixed(1)}%` : ''}
            </span>
          </div>
          <ProbabilityBarBreakdown probabilities={pred.probabilities} />
          <p className="text-xs leading-relaxed text-slate-300">{pred.explanation}</p>
        </div>
      </div>

      <InteractiveDisasterMap
        centerLat={snapshot.location.lat}
        centerLon={snapshot.location.lon}
        locationName={snapshot.location.name}
        fireRisk={pred.riskLevel}
        hotspots={snapshot.fire.hotspots}
        heightClass="h-[380px]"
      />

      {/* Active Hotspot Observations Table */}
      <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#0D121D]">
        <div className="border-b border-slate-800 px-4 py-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Latest Satellite Wildfire &amp; Thermal Observations
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead className="border-b border-slate-800 bg-[#07090E] text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Observation</th>
                <th className="px-4 py-2.5">Coordinates</th>
                <th className="px-4 py-2.5">Distance</th>
                <th className="px-4 py-2.5">Timestamp</th>
                <th className="px-4 py-2.5">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-slate-300">
              {snapshot.fire.hotspots.slice(0, 12).map((h) => (
                <tr key={h.id}>
                  <td className="px-4 py-2.5 font-sans text-slate-100">{h.title}</td>
                  <td className="px-4 py-2.5">
                    {h.lat.toFixed(3)}°, {h.lon.toFixed(3)}°
                  </td>
                  <td className="px-4 py-2.5">{h.distanceKm.toFixed(1)} km</td>
                  <td className="px-4 py-2.5">{h.date}</td>
                  <td className="px-4 py-2.5 text-slate-400">{h.source}</td>
                </tr>
              ))}
              {snapshot.fire.hotspots.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                    No active fire observations returned for current feed.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
