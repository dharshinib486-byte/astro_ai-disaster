import { Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DataStatusText } from '../components/StatusIndicator';
import { MonitoredLocation, SatelliteAnalysisRecord } from '../types/astro';

interface SatelliteAnalysisPageProps {
  selectedLocation: MonitoredLocation;
}

interface SpectralMetrics {
  waterIndexPct: number;
  thermalAnomalyPct: number;
  cloudDensityPct: number;
  vegetationPct: number;
}

function computeImageSpectralMetrics(
  img: HTMLImageElement
): { metrics: SpectralMetrics; dataUrl: string } {
  const canvas = document.createElement('canvas');
  const maxDim = 256;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      metrics: {
        waterIndexPct: 0,
        thermalAnomalyPct: 0,
        cloudDensityPct: 0,
        vegetationPct: 0,
      },
      dataUrl: '',
    };
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const totalPixels = canvas.width * canvas.height;

  let waterCount = 0;
  let thermalCount = 0;
  let cloudCount = 0;
  let vegCount = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const luminance = (r + g + b) / 3;

    if (luminance > 195 && Math.abs(r - b) < 25) {
      cloudCount++;
    } else if (r > 165 && r > g * 1.28 && r > b * 1.45) {
      thermalCount++;
    } else if (b > r * 1.18 && b >= g * 0.95 && luminance < 185) {
      waterCount++;
    } else if (g > r * 1.08 && g > b * 1.08 && luminance < 175) {
      vegCount++;
    }
  }

  return {
    metrics: {
      waterIndexPct: Number(((waterCount / totalPixels) * 100).toFixed(1)),
      thermalAnomalyPct: Number(((thermalCount / totalPixels) * 100).toFixed(1)),
      cloudDensityPct: Number(((cloudCount / totalPixels) * 100).toFixed(1)),
      vegetationPct: Number(((vegCount / totalPixels) * 100).toFixed(1)),
    },
    dataUrl: canvas.toDataURL('image/jpeg', 0.86),
  };
}

export function SatelliteAnalysisPage({
  selectedLocation,
}: SatelliteAnalysisPageProps) {
  const [previewUrl, setPreviewUrl] = useState<string>(
    '/src/assets/images/astro_earth_orbit_1795728540554.jpg'
  );
  const [filename, setFilename] = useState<string>('astro_earth_orbit_frame.jpg');
  const [metrics, setMetrics] = useState<SpectralMetrics | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latestResult, setLatestResult] = useState<SatelliteAnalysisRecord | null>(
    null
  );
  const [history, setHistory] = useState<SatelliteAnalysisRecord[]>([]);

  useEffect(() => {
    fetch('/api/satellite/history')
      .then((r) => r.json())
      .then((data: { analyses?: SatelliteAnalysisRecord[] }) => {
        if (data.analyses) setHistory(data.analyses);
      })
      .catch(() => {});
  }, []);

  const runPreprocessingAndAnalyze = async (srcUrl: string, fileLabel: string) => {
    setError(null);
    setAnalyzing(true);
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Failed to decode satellite image'));
        img.src = srcUrl;
      });

      const processed = computeImageSpectralMetrics(img);
      setMetrics(processed.metrics);

      const res = await fetch('/api/satellite/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: fileLabel,
          locationName: `${selectedLocation.name}, ${selectedLocation.region}`,
          imageBase64: processed.dataUrl,
          mimeType: 'image/jpeg',
          spectralMetrics: processed.metrics,
        }),
      });

      const data = (await res.json()) as {
        analysis?: SatelliteAnalysisRecord;
        error?: string;
      };
      if (!res.ok || !data.analysis) {
        throw new Error(data.error ?? 'Analysis endpoint returned an error');
      }

      setLatestResult(data.analysis);
      setHistory((prev) => [data.analysis!, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Satellite analysis failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPreviewUrl(reader.result);
        setFilename(file.name);
        void runPreprocessingAndAnalyze(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <p className="font-mono text-xs text-cyan-400">
            OPTICAL &amp; SPECTRAL PREPROCESSING · {selectedLocation.name.toUpperCase()}
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-50 sm:text-3xl">
            Satellite Image Analysis
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Upload a satellite or aerial frame for RGB spectral band preprocessing
            (water, thermal, cloud, vegetation proxies) and AI visual hazard assessment.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400">
            <Upload className="h-3.5 w-3.5" />
            <span>Upload Satellite Image</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
          <button
            type="button"
            disabled={analyzing}
            onClick={() => runPreprocessingAndAnalyze(previewUrl, filename)}
            className="whitespace-nowrap rounded-md border border-slate-700 bg-[#0D121D] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500 disabled:opacity-50"
          >
            {analyzing ? 'Analyzing Frame...' : 'Analyze Current Frame'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#0D121D] lg:col-span-6">
          <div className="border-b border-slate-800 px-4 py-2.5 font-mono text-xs text-slate-300">
            INPUT FRAME · {filename}
          </div>
          <div className="relative h-72 w-full bg-[#07090E]">
            <img
              src={previewUrl}
              alt="Satellite frame under analysis"
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain"
            />
          </div>
        </div>

        <div className="space-y-4 rounded-lg border border-slate-800 bg-[#0D121D] p-5 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <h2 className="font-display text-base font-semibold text-slate-100">
              Spectral Preprocessing &amp; AI Interpretation
            </h2>
            {latestResult && <DataStatusText status={latestResult.dataStatus} />}
          </div>

          <div className="grid grid-cols-2 gap-3 font-mono sm:grid-cols-4">
            <div className="rounded border border-slate-800 bg-[#07090E] p-3">
              <p className="text-[10px] text-slate-400">WATER PROXY</p>
              <p className="mt-1 text-lg font-semibold text-cyan-300">
                {metrics ? `${metrics.waterIndexPct}%` : '--'}
              </p>
            </div>
            <div className="rounded border border-slate-800 bg-[#07090E] p-3">
              <p className="text-[10px] text-slate-400">THERMAL PROXY</p>
              <p className="mt-1 text-lg font-semibold text-orange-300">
                {metrics ? `${metrics.thermalAnomalyPct}%` : '--'}
              </p>
            </div>
            <div className="rounded border border-slate-800 bg-[#07090E] p-3">
              <p className="text-[10px] text-slate-400">CLOUD ALBEDO</p>
              <p className="mt-1 text-lg font-semibold text-slate-200">
                {metrics ? `${metrics.cloudDensityPct}%` : '--'}
              </p>
            </div>
            <div className="rounded border border-slate-800 bg-[#07090E] p-3">
              <p className="text-[10px] text-slate-400">VEGETATION</p>
              <p className="mt-1 text-lg font-semibold text-emerald-300">
                {metrics ? `${metrics.vegetationPct}%` : '--'}
              </p>
            </div>
          </div>

          {latestResult ? (
            <div className="space-y-2 border-t border-slate-800 pt-3">
              <p className="font-mono text-xs text-cyan-300">
                DOMINANT SIGNATURE: {latestResult.dominantHazard}
              </p>
              <p className="text-xs leading-relaxed text-slate-300">
                {latestResult.aiSummary}
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              Click &ldquo;Analyze Current Frame&rdquo; or upload a satellite image to run
              256px spectral band preprocessing and Gemini Vision hazard analysis.
            </p>
          )}
        </div>
      </div>

      {/* Stored Satellite Analyses */}
      <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#0D121D]">
        <div className="border-b border-slate-800 px-4 py-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Stored Satellite Image Analysis Log (SQLite)
          </h3>
        </div>
        <div className="divide-y divide-slate-800/70">
          {history.map((item) => (
            <div key={item.id} className="space-y-1 px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                <span className="text-cyan-300">
                  {item.filename} · {item.locationName}
                </span>
                <span className="text-slate-400">
                  {item.dominantHazard} · {new Date(item.createdAt).toLocaleString()}
                </span>
              </div>
              <p className="text-slate-300">{item.aiSummary}</p>
            </div>
          ))}
          {history.length === 0 && (
            <p className="px-4 py-5 text-xs text-slate-400">
              No satellite image analyses stored yet.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
