import { Download, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  buildPayloadFromSnapshot,
  downloadAstroPdfReport,
} from '../components/PdfReportService';
import { DataStatusText, RiskLevelText } from '../components/StatusIndicator';
import {
  IntegratedTelemetrySnapshot,
  MLModelSummary,
  ObservationHistoryRecord,
  PredictionHistoryRecord,
  ReportRecord,
} from '../types/astro';

interface HistoryReportsPageProps {
  snapshot: IntegratedTelemetrySnapshot | null;
  models: MLModelSummary[];
  onRetrainModels: () => Promise<void>;
  onSaveReport: (category: string) => Promise<void>;
}

export function HistoryReportsPage({
  snapshot,
  models,
  onRetrainModels,
  onSaveReport,
}: HistoryReportsPageProps) {
  const [observations, setObservations] = useState<ObservationHistoryRecord[]>([]);
  const [predictions, setPredictions] = useState<PredictionHistoryRecord[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [retraining, setRetraining] = useState(false);

  const loadHistory = () => {
    fetch('/api/history')
      .then((r) => r.json())
      .then(
        (data: {
          observations?: ObservationHistoryRecord[];
          predictions?: PredictionHistoryRecord[];
          reports?: ReportRecord[];
        }) => {
          if (data.observations) setObservations(data.observations);
          if (data.predictions) setPredictions(data.predictions);
          if (data.reports) setReports(data.reports);
        }
      )
      .catch(() => {});
  };

  useEffect(() => {
    loadHistory();
  }, [snapshot]);

  const handleRetrain = async () => {
    setRetraining(true);
    try {
      await onRetrainModels();
    } finally {
      setRetraining(false);
    }
  };

  const handleGenerateReport = async (
    category: 'Flood' | 'Forest Fire' | 'Cyclone' | 'Integrated Rescue'
  ) => {
    if (!snapshot) return;
    downloadAstroPdfReport(buildPayloadFromSnapshot(snapshot, category));
    await onSaveReport(category);
    loadHistory();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <p className="font-mono text-xs text-cyan-400">
            SQLITE ARCHIVE &amp; MACHINE LEARNING DIAGNOSTICS
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-50 sm:text-3xl">
            History, ML Evaluation &amp; PDF Reports
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Inspect persisted observations, ML model training/validation metrics, and
            generate downloadable PDF disaster intelligence reports.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleRetrain()}
          disabled={retraining}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-slate-700 bg-[#0D121D] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${retraining ? 'animate-spin' : ''}`} />
          {retraining ? 'Training ML Models...' : 'Retrain All 3 ML Models'}
        </button>
      </div>

      {/* PDF Report Generator Bar */}
      {snapshot && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0D121D] p-4">
          <span className="font-mono text-xs text-slate-300">
            EXPORT PDF REPORT FOR {snapshot.location.name.toUpperCase()}:
          </span>
          <div className="flex flex-wrap gap-2">
            {(['Flood', 'Forest Fire', 'Cyclone', 'Integrated Rescue'] as const).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => void handleGenerateReport(cat)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
                >
                  <Download className="h-3.5 w-3.5" />
                  {cat} PDF
                </button>
              )
            )}
          </div>
        </div>
      )}

      {/* Trained Machine Learning Models & Honest Validation Evaluation */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {models.map((m) => (
          <article
            key={m.hazardType}
            className="space-y-3 rounded-lg border border-slate-800 bg-[#0D121D] p-5"
          >
            <div className="border-b border-slate-800 pb-2">
              <p className="font-mono text-[11px] text-cyan-400">
                {m.hazardType.toUpperCase()} MODEL · v{m.modelVersion}
              </p>
              <h2 className="font-display text-base font-semibold text-slate-100">
                {m.modelName}
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-2 font-mono text-xs">
              <div className="rounded border border-slate-800 bg-[#07090E] p-2.5">
                <p className="text-[10px] text-slate-400">VAL ACCURACY</p>
                <p className="text-lg font-semibold text-emerald-400">
                  {(m.evaluation.accuracy * 100).toFixed(1)}%
                </p>
              </div>
              <div className="rounded border border-slate-800 bg-[#07090E] p-2.5">
                <p className="text-[10px] text-slate-400">MACRO F1 SCORE</p>
                <p className="text-lg font-semibold text-cyan-300">
                  {m.evaluation.macroF1.toFixed(3)}
                </p>
              </div>
            </div>

            <div className="space-y-1 text-xs text-slate-300">
              <p>
                <span className="text-slate-400">Algorithm:</span> {m.algorithm}
              </p>
              <p>
                <span className="text-slate-400">Dataset:</span> {m.datasetName} (
                {m.evaluation.trainSamples} train / {m.evaluation.validationSamples} val)
              </p>
            </div>

            {/* 3x3 Confusion Matrix */}
            <div>
              <p className="mb-1 font-mono text-[10px] text-slate-400">
                VALIDATION CONFUSION MATRIX (LOW / MED / HIGH)
              </p>
              <table className="w-full border border-slate-800 text-center font-mono text-[11px]">
                <thead className="bg-[#07090E] text-slate-400">
                  <tr>
                    <th className="p-1">True\Pred</th>
                    <th className="p-1">Low</th>
                    <th className="p-1">Med</th>
                    <th className="p-1">High</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-slate-200">
                  {m.evaluation.confusionMatrix.map((row, rIdx) => (
                    <tr key={rIdx}>
                      <td className="bg-[#07090E] p-1 text-slate-400">
                        {m.evaluation.classes[rIdx]}
                      </td>
                      {row.map((val, cIdx) => (
                        <td key={cIdx} className="p-1">
                          {val}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        ))}
      </section>

      {/* Prediction History & Observation History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#0D121D]">
          <div className="border-b border-slate-800 px-4 py-3">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              ML Prediction Audit Log (SQLite)
            </h3>
          </div>
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead className="border-b border-slate-800 bg-[#07090E] text-slate-400">
                <tr>
                  <th className="px-3 py-2">Sector</th>
                  <th className="px-3 py-2">Hazard</th>
                  <th className="px-3 py-2">Risk</th>
                  <th className="px-3 py-2">Conf</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-slate-300">
                {predictions.slice(0, 20).map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2 font-sans">{p.locationName}</td>
                    <td className="px-3 py-2 font-sans">{p.hazardType}</td>
                    <td className="px-3 py-2">
                      <RiskLevelText level={p.riskLevel} />
                    </td>
                    <td className="px-3 py-2">{(p.confidence * 100).toFixed(0)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#0D121D]">
          <div className="border-b border-slate-800 px-4 py-3">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Generated Reports &amp; Observation Archive
            </h3>
          </div>
          <div className="max-h-80 divide-y divide-slate-800/70 overflow-y-auto">
            {reports.map((rep) => (
              <div key={rep.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                <div>
                  <p className="font-medium text-slate-100">{rep.title}</p>
                  <p className="font-mono text-[11px] text-slate-400">
                    {rep.reportCode} · {new Date(rep.createdAt).toLocaleString()}
                  </p>
                </div>
                <RiskLevelText level={rep.riskLevel} />
              </div>
            ))}
            {observations.slice(0, 10).map((obs) => (
              <div key={`obs-${obs.id}`} className="flex items-center justify-between px-4 py-2.5 text-xs">
                <div>
                  <p className="text-slate-200">
                    Telemetry Sync · {obs.locationName} ({obs.rainfall24hMm ?? '--'} mm rain)
                  </p>
                  <p className="font-mono text-[11px] text-slate-400">
                    {new Date(obs.observedAt).toLocaleString()}
                  </p>
                </div>
                <DataStatusText status={obs.dataStatus} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
