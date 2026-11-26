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

interface FloodPredictionPageProps {
  snapshot: IntegratedTelemetrySnapshot | null;
  modelSummary?: MLModelSummary;
  onSaveReport: (category: string) => Promise<void>;
}

export function FloodPredictionPage({
  snapshot,
  modelSummary,
  onSaveReport,
}: FloodPredictionPageProps) {
  if (!snapshot) {
    return (
      <div className="rounded-lg border border-slate-800 bg-[#0D121D] p-6 text-sm text-slate-300">
        Syncing live flood telemetry...
      </div>
    );
  }

  const pred = snapshot.predictions.flood;

  const handleDownloadPdf = async () => {
    downloadAstroPdfReport(buildPayloadFromSnapshot(snapshot, 'Flood'));
    await onSaveReport('Flood');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <p className="font-mono text-xs text-cyan-400">
            HYDRO-METEOROLOGICAL MODULE · {snapshot.location.name.toUpperCase()}
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-50 sm:text-3xl">
            Flood Prediction &amp; Basin Monitoring
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-400">
            <DataStatusText status={pred.dataStatus} />
            <span>·</span>
            <span className="font-mono">Observed: {snapshot.weather.observedAt}</span>
            <span>·</span>
            <span>Source: {snapshot.riverFlood.source}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownloadPdf}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
        >
          <Download className="h-3.5 w-3.5" />
          Download Flood PDF Report
        </button>
      </div>

      {/* Telemetry Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-800 bg-[#0D121D] p-4">
          <p className="font-mono text-xs text-slate-400">24H CUMULATIVE RAINFALL</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-100">
            {snapshot.weather.rainfall24hMm !== null
              ? snapshot.weather.rainfall24hMm.toFixed(1)
              : '--'}
            <span className="ml-1.5 text-xs text-slate-400">mm</span>
          </p>
          <p className="mt-1 font-mono text-xs text-slate-400">
            72h Window: {snapshot.weather.rainfall72hMm ?? '--'} mm
          </p>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0D121D] p-4">
          <p className="font-mono text-xs text-slate-400">GLOFAS RIVER DISCHARGE</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-100">
            {snapshot.riverFlood.riverDischargeM3s !== null
              ? snapshot.riverFlood.riverDischargeM3s.toFixed(1)
              : '--'}
            <span className="ml-1.5 text-xs text-slate-400">m³/s</span>
          </p>
          <p className="mt-1 font-mono text-xs text-slate-400">
            Ratio vs Mean: {snapshot.riverFlood.dischargeRatio ?? '--'}x
          </p>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0D121D] p-4">
          <p className="font-mono text-xs text-slate-400">SOIL MOISTURE (0-7 CM)</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-100">
            {snapshot.weather.soilMoisture !== null
              ? snapshot.weather.soilMoisture.toFixed(3)
              : '--'}
            <span className="ml-1.5 text-xs text-slate-400">m³/m³</span>
          </p>
          <p className="mt-1 font-mono text-xs text-slate-400">
            Elevation: {snapshot.location.elevationM} m
          </p>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0D121D] p-4">
          <p className="font-mono text-xs text-slate-400">ML FLOOD CLASSIFICATION</p>
          <div className="mt-2">
            <RiskLevelText level={pred.riskLevel} />
          </div>
          <p className="mt-2 font-mono text-xs text-slate-400">
            Confidence: {(pred.confidence * 100).toFixed(1)}% · v{pred.modelVersion}
          </p>
        </div>
      </div>

      {/* Charts + ML Explanation */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <HourlyTelemetryChart data={snapshot.weather.hourlyForecast} mode="rain" />
        </div>

        <div className="space-y-4 rounded-lg border border-slate-800 bg-[#0D121D] p-5 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Flood ML Probabilities &amp; Drivers
            </h2>
            <span className="font-mono text-xs text-slate-400">
              {modelSummary ? `Val Acc ${(modelSummary.evaluation.accuracy * 100).toFixed(1)}%` : ''}
            </span>
          </div>

          <ProbabilityBarBreakdown probabilities={pred.probabilities} />

          <p className="text-xs leading-relaxed text-slate-300">{pred.explanation}</p>

          <div className="space-y-1.5 border-t border-slate-800 pt-3">
            <p className="font-mono text-[11px] text-slate-400">TOP FEATURE CONTRIBUTIONS</p>
            {pred.topFactors.map((f) => (
              <div
                key={f.feature}
                className="flex items-center justify-between font-mono text-xs text-slate-300"
              >
                <span>{f.label}</span>
                <span>
                  {f.value} {f.unit} ({f.impactScore >= 0 ? '+' : ''}
                  {f.impactScore})
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Flood Risk Geospatial Map */}
      <InteractiveDisasterMap
        centerLat={snapshot.location.lat}
        centerLon={snapshot.location.lon}
        locationName={snapshot.location.name}
        floodRisk={pred.riskLevel}
        heightClass="h-[380px]"
      />

      {/* Limitations */}
      <div className="rounded-lg border border-slate-800 bg-[#0D121D] p-4 text-xs text-slate-400">
        <p className="mb-1.5 font-mono font-semibold text-slate-300">
          MODEL LIMITATIONS &amp; OFFICIAL SOURCE NOTICE
        </p>
        <ul className="list-disc space-y-1 pl-4">
          {pred.limitations.map((lim, i) => (
            <li key={i}>{lim}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
