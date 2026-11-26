import {
  CloudRain,
  Compass,
  Flame,
  RefreshCw,
  ShieldAlert,
  Wind,
} from 'lucide-react';
import { OrbitalEarthViewport } from '../components/OrbitalEarthViewport';
import { DataStatusText, RiskLevelText } from '../components/StatusIndicator';
import { IntegratedTelemetrySnapshot, MonitoredLocation } from '../types/astro';

export type AstroPageId =
  | 'command'
  | 'flood'
  | 'fire'
  | 'cyclone'
  | 'satellite'
  | 'map'
  | 'alerts'
  | 'assistant'
  | 'rescue'
  | 'history';

interface CommandCenterPageProps {
  snapshot: IntegratedTelemetrySnapshot | null;
  locations: MonitoredLocation[];
  selectedLocation: MonitoredLocation;
  loading: boolean;
  onSelectLocation: (loc: MonitoredLocation) => void;
  onSyncLive: () => void;
  onSimulateDemo: (scenario: 'flood' | 'fire' | 'cyclone') => void;
  onNavigate: (page: AstroPageId) => void;
}

export function CommandCenterPage({
  snapshot,
  locations,
  selectedLocation,
  loading,
  onSelectLocation,
  onSyncLive,
  onSimulateDemo,
  onNavigate,
}: CommandCenterPageProps) {
  const overallRisk = snapshot?.overallRisk ?? 'Low';

  return (
    <div className="space-y-6">
      {/* Hero Split: Command Narrative + Orbital Earth Telemetry Viewport */}
      <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-lg border border-slate-800 bg-[#0D121D]/92 p-6 lg:col-span-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-400">
              <span>{snapshot?.appMode ?? 'INITIALIZING TELEMETRY'}</span>
              <span>
                {snapshot
                  ? `SYNCED ${new Date(snapshot.lastSyncAt).toLocaleTimeString()}`
                  : 'AWAITING SYNC'}
              </span>
            </div>

            <h1 className="font-display text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl [text-wrap:balance]">
              ASTRO Disaster Intelligence Command
            </h1>

            <p className="text-sm leading-relaxed text-slate-300">
              Space-based Earth observation and machine learning risk assessment
              for Floods, Cyclones, and Forest Fires across Indian and global
              monitoring corridors. Decision-support telemetry grounded on live
              meteorological, river-basin, and NASA EONET/FIRMS feeds.
            </p>

            {/* Quick Location Selector */}
            <div className="space-y-2 pt-2">
              <label
                htmlFor="command-location-select"
                className="block font-mono text-xs text-slate-400"
              >
                ACTIVE MONITORING SECTOR
              </label>
              <div className="flex flex-wrap gap-2">
                <select
                  id="command-location-select"
                  value={selectedLocation.id}
                  onChange={(e) => {
                    const found = locations.find((l) => l.id === e.target.value);
                    if (found) onSelectLocation(found);
                  }}
                  className="min-w-[200px] flex-1 rounded-md border border-slate-700 bg-[#07090E] px-3 py-2 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none"
                >
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name} · {loc.region} ({loc.lat.toFixed(2)}°, {loc.lon.toFixed(2)}°)
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={onSyncLive}
                  disabled={loading}
                  className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  {loading ? 'Syncing...' : 'Sync Live Data'}
                </button>
              </div>
              <p className="text-xs text-slate-400">{selectedLocation.notes}</p>
            </div>
          </div>

          <div className="mt-6 border-t border-slate-800 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-mono text-slate-400">DEMO SCENARIO TESTER</span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => onSimulateDemo('flood')}
                  className="whitespace-nowrap rounded border border-slate-700 px-2.5 py-1 font-mono text-xs text-slate-300 transition-colors hover:border-cyan-500 hover:text-cyan-300"
                >
                  Demo Flood
                </button>
                <button
                  type="button"
                  onClick={() => onSimulateDemo('fire')}
                  className="whitespace-nowrap rounded border border-slate-700 px-2.5 py-1 font-mono text-xs text-slate-300 transition-colors hover:border-amber-500 hover:text-amber-300"
                >
                  Demo Fire
                </button>
                <button
                  type="button"
                  onClick={() => onSimulateDemo('cyclone')}
                  className="whitespace-nowrap rounded border border-slate-700 px-2.5 py-1 font-mono text-xs text-slate-300 transition-colors hover:border-violet-500 hover:text-violet-300"
                >
                  Demo Cyclone
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7">
          <OrbitalEarthViewport
            location={selectedLocation}
            overallRisk={overallRisk}
          />
        </div>
      </section>

      {/* 3 Primary Disaster Intelligence Modules */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Flood Card */}
        <article className="flex flex-col justify-between rounded-lg border border-slate-800 bg-[#0D121D]/92 p-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-display text-lg font-semibold text-slate-100">
                <CloudRain className="h-4 w-4 text-cyan-400" />
                Flood Prediction
              </span>
              <RiskLevelText level={snapshot?.predictions.flood.riskLevel ?? 'Low'} />
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <DataStatusText status={snapshot?.predictions.flood.dataStatus ?? 'API UNAVAILABLE'} />
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                Conf {Math.round((snapshot?.predictions.flood.confidence ?? 0) * 100)}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-slate-800/80 pt-3 font-mono">
              <div>
                <p className="text-[11px] text-slate-400">24H RAINFALL</p>
                <p className="text-xl font-semibold text-slate-100">
                  {snapshot?.weather.rainfall24hMm !== null &&
                  snapshot?.weather.rainfall24hMm !== undefined
                    ? snapshot.weather.rainfall24hMm.toFixed(1)
                    : '--'}
                  <span className="ml-1 text-xs text-slate-400">mm</span>
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">RIVER DISCHARGE</p>
                <p className="text-xl font-semibold text-slate-100">
                  {snapshot?.riverFlood.riverDischargeM3s !== null &&
                  snapshot?.riverFlood.riverDischargeM3s !== undefined
                    ? snapshot.riverFlood.riverDischargeM3s.toFixed(0)
                    : '--'}
                  <span className="ml-1 text-xs text-slate-400">m³/s</span>
                </p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('flood')}
            className="mt-4 w-full rounded-md border border-slate-700 bg-[#07090E] px-3 py-2 text-xs font-medium text-cyan-300 transition-colors hover:border-cyan-500"
          >
            Open Flood Telemetry
          </button>
        </article>

        {/* Forest Fire Card */}
        <article className="flex flex-col justify-between rounded-lg border border-slate-800 bg-[#0D121D]/92 p-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-display text-lg font-semibold text-slate-100">
                <Flame className="h-4 w-4 text-amber-400" />
                Forest Fire Detection
              </span>
              <RiskLevelText level={snapshot?.predictions.fire.riskLevel ?? 'Low'} />
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <DataStatusText status={snapshot?.fire.status ?? 'API UNAVAILABLE'} />
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                Conf {Math.round((snapshot?.predictions.fire.confidence ?? 0) * 100)}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-slate-800/80 pt-3 font-mono">
              <div>
                <p className="text-[11px] text-slate-400">HOTSPOTS (&le;250 KM)</p>
                <p className="text-xl font-semibold text-slate-100">
                  {snapshot?.fire.nearbyHotspotsCount ?? 0}
                  <span className="ml-1 text-xs text-slate-400">obs</span>
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">TEMP / RH</p>
                <p className="text-xl font-semibold text-slate-100">
                  {snapshot?.weather.temperatureC !== null &&
                  snapshot?.weather.temperatureC !== undefined
                    ? snapshot.weather.temperatureC.toFixed(0)
                    : '--'}
                  ° / {snapshot?.weather.humidityPct ?? '--'}%
                </p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('fire')}
            className="mt-4 w-full rounded-md border border-slate-700 bg-[#07090E] px-3 py-2 text-xs font-medium text-amber-300 transition-colors hover:border-amber-500"
          >
            Open Fire Monitoring
          </button>
        </article>

        {/* Cyclone Card */}
        <article className="flex flex-col justify-between rounded-lg border border-slate-800 bg-[#0D121D]/92 p-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-display text-lg font-semibold text-slate-100">
                <Wind className="h-4 w-4 text-violet-400" />
                Cyclone Monitoring
              </span>
              <RiskLevelText level={snapshot?.predictions.cyclone.riskLevel ?? 'Low'} />
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <DataStatusText status={snapshot?.cyclone.status ?? 'API UNAVAILABLE'} />
              <span aria-hidden="true">·</span>
              <span className="font-mono">
                Conf {Math.round((snapshot?.predictions.cyclone.confidence ?? 0) * 100)}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-slate-800/80 pt-3 font-mono">
              <div>
                <p className="text-[11px] text-slate-400">MSL PRESSURE</p>
                <p className="text-xl font-semibold text-slate-100">
                  {snapshot?.weather.pressureHpa !== null &&
                  snapshot?.weather.pressureHpa !== undefined
                    ? snapshot.weather.pressureHpa.toFixed(0)
                    : '--'}
                  <span className="ml-1 text-xs text-slate-400">hPa</span>
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">WIND / STORMS</p>
                <p className="text-xl font-semibold text-slate-100">
                  {snapshot?.weather.windSpeedKmh !== null &&
                  snapshot?.weather.windSpeedKmh !== undefined
                    ? snapshot.weather.windSpeedKmh.toFixed(0)
                    : '--'}
                  <span className="ml-1 text-xs text-slate-400">
                    km/h · {snapshot?.cyclone.nearbyStormEvents.length ?? 0}
                  </span>
                </p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('cyclone')}
            className="mt-4 w-full rounded-md border border-slate-700 bg-[#07090E] px-3 py-2 text-xs font-medium text-violet-300 transition-colors hover:border-violet-500"
          >
            Open Cyclone Monitor
          </button>
        </article>
      </section>

      {/* Planetary Observatory Strip + System Connection Status */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#0D121D]/92 lg:col-span-6">
          <div className="relative h-48 w-full overflow-hidden border-b border-slate-800">
            <img
              src="/src/assets/images/astro_planetary_system_1795728541830.jpg"
              alt="Solar planetary bodies Earth, Moon, Mars, Jupiter, and Saturn on orbital arcs"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover opacity-90"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0D121D] via-transparent to-transparent" />
            <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs font-mono text-slate-200">
              <span>PLANETARY OBSERVATORY REFERENCE · EARTH / MOON / MARS / JUPITER / SATURN</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="flex items-center gap-2 rounded border border-slate-800 bg-[#07090E] px-3 py-2.5 text-left text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500"
            >
              <Compass className="h-4 w-4 text-cyan-400 shrink-0" />
              <span>Risk Map</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="flex items-center gap-2 rounded border border-slate-800 bg-[#07090E] px-3 py-2.5 text-left text-xs font-medium text-slate-200 transition-colors hover:border-amber-500"
            >
              <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0" />
              <span>Early Warnings</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('rescue')}
              className="rounded border border-slate-800 bg-[#07090E] px-3 py-2.5 text-left text-xs font-medium text-slate-200 transition-colors hover:border-emerald-500"
            >
              Rescue Hospitals
            </button>
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="rounded border border-slate-800 bg-[#07090E] px-3 py-2.5 text-left text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500"
            >
              AI Assistant
            </button>
          </div>
        </div>

        {/* Genuine System & API Connection Matrix */}
        <div className="rounded-lg border border-slate-800 bg-[#0D121D]/92 p-5 lg:col-span-6">
          <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
            <h2 className="font-display text-base font-semibold text-slate-100">
              API &amp; Machine Learning Pipeline Status
            </h2>
            <span className="font-mono text-xs text-slate-400">
              {snapshot?.systemStatus.mlModelsLoaded ?? 3} / 3 ML MODELS LOADED
            </span>
          </div>

          <div className="divide-y divide-slate-800/80 text-xs">
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-300">Open-Meteo Meteorological Feed</span>
              <DataStatusText status={snapshot?.systemStatus.weatherApi ?? 'API UNAVAILABLE'} />
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-300">Open-Meteo GloFAS River Flood Feed</span>
              <DataStatusText status={snapshot?.systemStatus.floodApi ?? 'API UNAVAILABLE'} />
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-300">NASA EONET v3 Natural Events</span>
              <DataStatusText status={snapshot?.systemStatus.nasaEonetApi ?? 'API UNAVAILABLE'} />
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-300">NASA FIRMS VIIRS Direct Feed</span>
              <DataStatusText status={snapshot?.systemStatus.nasaFirmsApi ?? 'API UNAVAILABLE'} />
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-300">SQLite Persistence Engine (astro.db)</span>
              <span className="font-mono text-emerald-400">● {snapshot?.systemStatus.database ?? 'CONNECTED'}</span>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="text-slate-300">Gemini AI Disaster Agent</span>
              <span
                className={`font-mono ${
                  snapshot?.systemStatus.geminiAgentConfigured
                    ? 'text-emerald-400'
                    : 'text-amber-400'
                }`}
              >
                {snapshot?.systemStatus.geminiAgentConfigured
                  ? '● CONFIGURED (SERVER-SIDE)'
                  : '▲ DETERMINISTIC MODE (NO KEY)'}
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
