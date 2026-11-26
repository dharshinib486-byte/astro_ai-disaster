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

interface CycloneMonitoringPageProps {
  snapshot: IntegratedTelemetrySnapshot | null;
  modelSummary?: MLModelSummary;
  onSaveReport: (category: string) => Promise<void>;
}

const HISTORICAL_INDIAN_CYCLONES = [
  {
    name: 'Cyclone Michaung',
    year: 'Dec 2023',
    basin: 'Bay of Bengal (Chennai / Andhra Coast)',
    peakWindKmh: '110 km/h',
    minPressureHpa: '986 hPa',
    impact: 'Extreme urban flooding across Chennai & coastal Nellore',
  },
  {
    name: 'Cyclone Biparjoy',
    year: 'Jun 2023',
    basin: 'Arabian Sea (Gujarat Coast)',
    peakWindKmh: '165 km/h',
    minPressureHpa: '958 hPa',
    impact: 'Severe storm surge & coastal infrastructure damage in Kutch',
  },
  {
    name: 'Cyclone Tauktae',
    year: 'May 2021',
    basin: 'Arabian Sea (Kerala / Mumbai / Gujarat)',
    peakWindKmh: '185 km/h',
    minPressureHpa: '950 hPa',
    impact: 'Heavy coastal squalls & maritime disruptions along west coast',
  },
  {
    name: 'Cyclone Amphan',
    year: 'May 2020',
    basin: 'Bay of Bengal (Odisha / Kolkata / Sundarbans)',
    peakWindKmh: '240 km/h',
    minPressureHpa: '920 hPa',
    impact: 'Super cyclonic storm causing widespread power & delta inundation',
  },
];

export function CycloneMonitoringPage({
  snapshot,
  modelSummary,
  onSaveReport,
}: CycloneMonitoringPageProps) {
  if (!snapshot) {
    return (
      <div className="rounded-lg border border-slate-800 bg-[#0D121D] p-6 text-sm text-slate-300">
        Syncing cyclone &amp; atmospheric pressure telemetry...
      </div>
    );
  }

  const pred = snapshot.predictions.cyclone;

  const handleDownloadPdf = async () => {
    downloadAstroPdfReport(buildPayloadFromSnapshot(snapshot, 'Cyclone'));
    await onSaveReport('Cyclone');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <p className="font-mono text-xs text-violet-400">
            SYNOPTIC CYCLONE MODULE · {snapshot.location.name.toUpperCase()}
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-50 sm:text-3xl">
            Cyclone Monitoring &amp; Synoptic Stress
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-400">
            <DataStatusText status={snapshot.cyclone.status} />
            <span>·</span>
            <span className="font-mono">Observed: {snapshot.cyclone.observedAt}</span>
            <span>·</span>
            <span>Source: {snapshot.cyclone.source}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownloadPdf}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-violet-500 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-400"
        >
          <Download className="h-3.5 w-3.5" />
          Download Cyclone PDF Report
        </button>
      </div>

      {/* Important Scientific Accuracy Notice */}
      <div className="rounded-lg border border-slate-800 bg-[#0A0E18] p-4 text-xs text-slate-300">
        <span className="font-mono font-semibold text-violet-300">
          FORECASTING BOUNDARY NOTICE:{' '}
        </span>
        ASTRO monitors real-time surface pressure anomalies, wind velocity, and active NASA
        EONET storm observations. It does NOT claim to predict exact future cyclone
        landfall paths — consult official IMD (RSMC New Delhi), NHC, or JTWC track cones.
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-800 bg-[#0D121D] p-4">
          <p className="font-mono text-xs text-slate-400">MSL PRESSURE</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-100">
            {snapshot.weather.pressureHpa ?? '--'}
            <span className="ml-1.5 text-xs text-slate-400">hPa</span>
          </p>
          <p className="mt-1 font-mono text-xs text-slate-400">
            Deficit vs 1013: {snapshot.cyclone.pressureDropHpa ?? '--'} hPa
          </p>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0D121D] p-4">
          <p className="font-mono text-xs text-slate-400">SUSTAINED WIND / GUSTS</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-100">
            {snapshot.weather.windSpeedKmh ?? '--'}
            <span className="ml-1.5 text-xs text-slate-400">km/h</span>
          </p>
          <p className="mt-1 font-mono text-xs text-slate-400">
            Gusts: {snapshot.weather.windGustsKmh ?? '--'} km/h
          </p>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0D121D] p-4">
          <p className="font-mono text-xs text-slate-400">ACTIVE EONET STORMS</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-100">
            {snapshot.cyclone.nearbyStormEvents.length}
            <span className="ml-1.5 text-xs text-slate-400">
              regional / {snapshot.cyclone.activeStormEventsCount} global
            </span>
          </p>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0D121D] p-4">
          <p className="font-mono text-xs text-slate-400">ML SYNOPTIC RISK</p>
          <div className="mt-2">
            <RiskLevelText level={pred.riskLevel} />
          </div>
          <p className="mt-2 font-mono text-xs text-slate-400">
            Confidence: {(pred.confidence * 100).toFixed(1)}%
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <HourlyTelemetryChart
            data={snapshot.weather.hourlyForecast}
            mode="wind-pressure"
          />
        </div>

        <div className="space-y-4 rounded-lg border border-slate-800 bg-[#0D121D] p-5 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Cyclone Risk Probabilities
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
        cycloneRisk={pred.riskLevel}
        stormEvents={snapshot.cyclone.globalStormEvents}
        heightClass="h-[360px]"
      />

      {/* Historical Reference Cyclone Records */}
      <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#0D121D]">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Historical North Indian Ocean Cyclone Reference Archive
          </h3>
          <DataStatusText status="HISTORICAL" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead className="border-b border-slate-800 bg-[#07090E] text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Cyclone</th>
                <th className="px-4 py-2.5">Period</th>
                <th className="px-4 py-2.5">Basin</th>
                <th className="px-4 py-2.5">Peak Wind</th>
                <th className="px-4 py-2.5">Min Pressure</th>
                <th className="px-4 py-2.5">Recorded Impact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-slate-300">
              {HISTORICAL_INDIAN_CYCLONES.map((c) => (
                <tr key={c.name}>
                  <td className="px-4 py-2.5 font-sans font-medium text-slate-100">
                    {c.name}
                  </td>
                  <td className="px-4 py-2.5">{c.year}</td>
                  <td className="px-4 py-2.5 font-sans">{c.basin}</td>
                  <td className="px-4 py-2.5">{c.peakWindKmh}</td>
                  <td className="px-4 py-2.5">{c.minPressureHpa}</td>
                  <td className="px-4 py-2.5 font-sans text-slate-400">{c.impact}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
