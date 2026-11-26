import {
  Activity,
  Bot,
  CloudRain,
  Compass,
  FileText,
  Flame,
  HeartPulse,
  RefreshCw,
  Satellite,
  ShieldAlert,
  Wind,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { SpaceBackdrop } from './components/SpaceBackdrop';
import { AiAssistantPage } from './pages/AiAssistantPage';
import { AstroPageId, CommandCenterPage } from './pages/CommandCenterPage';
import { CycloneMonitoringPage } from './pages/CycloneMonitoringPage';
import { DisasterRiskMapPage } from './pages/DisasterRiskMapPage';
import { EarlyWarningsPage } from './pages/EarlyWarningsPage';
import { FloodPredictionPage } from './pages/FloodPredictionPage';
import { ForestFirePage } from './pages/ForestFirePage';
import { HistoryReportsPage } from './pages/HistoryReportsPage';
import { RescueSupportPage } from './pages/RescueSupportPage';
import { SatelliteAnalysisPage } from './pages/SatelliteAnalysisPage';
import {
  AlertRecord,
  HospitalSearchResult,
  IntegratedTelemetrySnapshot,
  MLModelSummary,
  MonitoredLocation,
} from './types/astro';

const NAV_ITEMS: Array<{
  id: AstroPageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'command', label: 'Command Center', icon: Activity },
  { id: 'flood', label: 'Flood Prediction', icon: CloudRain },
  { id: 'fire', label: 'Forest Fire', icon: Flame },
  { id: 'cyclone', label: 'Cyclone Monitor', icon: Wind },
  { id: 'satellite', label: 'Satellite Analysis', icon: Satellite },
  { id: 'map', label: 'Disaster Risk Map', icon: Compass },
  { id: 'alerts', label: 'Early Warnings', icon: ShieldAlert },
  { id: 'assistant', label: 'AI Assistant', icon: Bot },
  { id: 'rescue', label: 'Rescue Support', icon: HeartPulse },
  { id: 'history', label: 'History & Reports', icon: FileText },
];

export default function App() {
  const [activePage, setActivePage] = useState<AstroPageId>('command');
  const [locations, setLocations] = useState<MonitoredLocation[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<MonitoredLocation>({
    id: 'chennai',
    name: 'Chennai',
    region: 'Tamil Nadu',
    country: 'India',
    lat: 13.0827,
    lon: 80.2707,
    elevationM: 6,
    coastal: true,
    notes: 'Bay of Bengal coastal basin; Northeast Monsoon flood & cyclone corridor',
  });
  const [snapshot, setSnapshot] = useState<IntegratedTelemetrySnapshot | null>(null);
  const [models, setModels] = useState<MLModelSummary[]>([]);
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [hospitalResult, setHospitalResult] = useState<HospitalSearchResult | null>(null);
  const [loadingTelemetry, setLoadingTelemetry] = useState(false);
  const [loadingHospitals, setLoadingHospitals] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadAlerts = useCallback(async () => {
    try {
      const res = await fetch('/api/alerts');
      const data = (await res.json()) as { alerts?: AlertRecord[] };
      if (data.alerts) setAlerts(data.alerts);
    } catch {
      // ignore transient error
    }
  }, []);

  const loadModels = useCallback(async () => {
    try {
      const res = await fetch('/api/ml/models');
      const data = (await res.json()) as { models?: MLModelSummary[] };
      if (data.models) setModels(data.models);
    } catch {
      // ignore transient error
    }
  }, []);

  const fetchHospitalsForLocation = useCallback(async (loc: MonitoredLocation) => {
    setLoadingHospitals(true);
    try {
      const res = await fetch(`/api/hospitals?lat=${loc.lat}&lon=${loc.lon}&radius=15000`);
      const data = (await res.json()) as HospitalSearchResult;
      setHospitalResult(data);
    } catch {
      setHospitalResult({
        status: 'API UNAVAILABLE',
        source: 'OpenStreetMap Overpass API',
        retrievedAt: new Date().toISOString(),
        hospitals: [],
        error: 'Unable to reach hospital verification API.',
      });
    } finally {
      setLoadingHospitals(false);
    }
  }, []);

  const syncTelemetryForLocation = useCallback(
    async (loc: MonitoredLocation) => {
      setLoadingTelemetry(true);
      setErrorMessage(null);
      try {
        const res = await fetch('/api/telemetry/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ location: loc }),
        });
        const data = (await res.json()) as IntegratedTelemetrySnapshot & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error ?? 'Telemetry sync failed');
        }
        setSnapshot(data);
        await loadAlerts();
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to sync telemetry'
        );
      } finally {
        setLoadingTelemetry(false);
      }
    },
    [loadAlerts]
  );

  useEffect(() => {
    const bootstrap = async () => {
      try {
        const locRes = await fetch('/api/locations');
        const locData = (await locRes.json()) as { locations?: MonitoredLocation[] };
        if (locData.locations && locData.locations.length > 0) {
          setLocations(locData.locations);
          const initial =
            locData.locations.find((l) => l.id === 'chennai') ?? locData.locations[0];
          setSelectedLocation(initial);
          await Promise.all([
            syncTelemetryForLocation(initial),
            fetchHospitalsForLocation(initial),
            loadModels(),
            loadAlerts(),
          ]);
          return;
        }
      } catch {
        // Fallback to default location
      }
      await Promise.all([
        syncTelemetryForLocation(selectedLocation),
        fetchHospitalsForLocation(selectedLocation),
        loadModels(),
        loadAlerts(),
      ]);
    };

    void bootstrap();
  }, []);

  const handleSelectLocation = (loc: MonitoredLocation) => {
    setSelectedLocation(loc);
    void syncTelemetryForLocation(loc);
    void fetchHospitalsForLocation(loc);
  };

  const handleAddAndSelectLocation = async (loc: MonitoredLocation) => {
    try {
      await fetch('/api/locations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loc),
      });
      setLocations((prev) =>
        prev.some((p) => p.id === loc.id) ? prev : [...prev, loc]
      );
    } catch {
      // proceed with transient selection
    }
    handleSelectLocation(loc);
  };

  const handleSimulateDemo = async (scenario: 'flood' | 'fire' | 'cyclone') => {
    setLoadingTelemetry(true);
    try {
      const res = await fetch('/api/demo/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locationId: selectedLocation.id, scenario }),
      });
      const data = (await res.json()) as IntegratedTelemetrySnapshot;
      setSnapshot(data);
    } finally {
      setLoadingTelemetry(false);
    }
  };

  const handleAcknowledgeAlert = async (id: number) => {
    await fetch(`/api/alerts/${id}/acknowledge`, { method: 'POST' });
    await loadAlerts();
  };

  const handleRetrainModels = async () => {
    const res = await fetch('/api/ml/retrain', { method: 'POST' });
    const data = (await res.json()) as { models?: MLModelSummary[] };
    if (data.models) setModels(data.models);
  };

  const handleSaveReport = async (category: string) => {
    if (!snapshot) return;
    const riskLevel =
      category === 'Flood'
        ? snapshot.predictions.flood.riskLevel
        : category === 'Forest Fire'
          ? snapshot.predictions.fire.riskLevel
          : category === 'Cyclone'
            ? snapshot.predictions.cyclone.riskLevel
            : snapshot.overallRisk;

    await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: `ASTRO ${category} Intelligence Report — ${snapshot.location.name}`,
        disasterCategory: category,
        locationName: snapshot.location.name,
        riskLevel,
        dataStatus: snapshot.weather.status,
        summary: {
          observedAt: snapshot.weather.observedAt,
          rainfall24hMm: snapshot.weather.rainfall24hMm,
          temperatureC: snapshot.weather.temperatureC,
          pressureHpa: snapshot.weather.pressureHpa,
        },
      }),
    });
  };

  const activeFloodModel = models.find((m) => m.hazardType === 'Flood');
  const activeFireModel = models.find((m) => m.hazardType === 'Forest Fire');
  const activeCycloneModel = models.find((m) => m.hazardType === 'Cyclone');

  return (
    <div className="relative min-h-screen bg-[#07090E] text-slate-100">
      <SpaceBackdrop />

      <div className="relative z-10 flex min-h-screen flex-col">
        {/* Top Bar Contract: Zone 1 (Wordmark) — Zone 2 (5 concise nav links) — Zone 3 (1 Primary CTA) */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-8 border-b border-slate-800/90 bg-[#07090E]/92 px-6 py-3.5 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setActivePage('command')}
            className="font-display text-xl font-bold tracking-wider text-cyan-400 whitespace-nowrap shrink-0"
          >
            ASTRO
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <button
              type="button"
              onClick={() => setActivePage('command')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-cyan-300 ${
                activePage === 'command' ? 'text-cyan-400 underline underline-offset-8' : ''
              }`}
            >
              Command Center
            </button>
            <button
              type="button"
              onClick={() => setActivePage('flood')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-cyan-300 ${
                activePage === 'flood' || activePage === 'fire' || activePage === 'cyclone'
                  ? 'text-cyan-400 underline underline-offset-8'
                  : ''
              }`}
            >
              Hazard Modules
            </button>
            <button
              type="button"
              onClick={() => setActivePage('map')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-cyan-300 ${
                activePage === 'map' ? 'text-cyan-400 underline underline-offset-8' : ''
              }`}
            >
              Risk Map
            </button>
            <button
              type="button"
              onClick={() => setActivePage('assistant')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-cyan-300 ${
                activePage === 'assistant' ? 'text-cyan-400 underline underline-offset-8' : ''
              }`}
            >
              AI Assistant
            </button>
            <button
              type="button"
              onClick={() => setActivePage('rescue')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-cyan-300 ${
                activePage === 'rescue' || activePage === 'history'
                  ? 'text-cyan-400 underline underline-offset-8'
                  : ''
              }`}
            >
              Rescue &amp; Reports
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => void syncTelemetryForLocation(selectedLocation)}
              disabled={loadingTelemetry}
              className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingTelemetry ? 'animate-spin' : ''}`}
              />
              {loadingTelemetry ? 'Syncing...' : 'Sync Telemetry'}
            </button>
          </div>
        </header>

        {/* Main Asymmetric Console: Left Mission Rail (All 10 Pages) + Primary Viewport */}
        <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col lg:flex-row">
          <aside className="border-b border-slate-800/80 bg-[#0A0E18]/85 p-3 lg:w-60 lg:shrink-0 lg:border-r lg:border-b-0 lg:p-4">
            <p className="mb-2 hidden px-2 font-mono text-[11px] text-slate-400 lg:block">
              MISSION MODULES (10)
            </p>
            <div className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActivePage(item.id)}
                    className={`flex items-center gap-2.5 whitespace-nowrap shrink-0 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-cyan-500/15 text-cyan-300'
                        : 'text-slate-300 hover:bg-slate-800/60 hover:text-slate-100'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </aside>

          <main className="flex-1 p-4 sm:p-6 lg:p-8">
            {errorMessage && (
              <div className="mb-5 rounded-md border border-rose-500/40 bg-rose-950/35 px-4 py-3 text-xs text-rose-200">
                {errorMessage}
              </div>
            )}

            {activePage === 'command' && (
              <CommandCenterPage
                snapshot={snapshot}
                locations={locations}
                selectedLocation={selectedLocation}
                loading={loadingTelemetry}
                onSelectLocation={handleSelectLocation}
                onSyncLive={() => void syncTelemetryForLocation(selectedLocation)}
                onSimulateDemo={(sc) => void handleSimulateDemo(sc)}
                onNavigate={setActivePage}
              />
            )}

            {activePage === 'flood' && (
              <FloodPredictionPage
                snapshot={snapshot}
                modelSummary={activeFloodModel}
                onSaveReport={handleSaveReport}
              />
            )}

            {activePage === 'fire' && (
              <ForestFirePage
                snapshot={snapshot}
                modelSummary={activeFireModel}
                onSaveReport={handleSaveReport}
              />
            )}

            {activePage === 'cyclone' && (
              <CycloneMonitoringPage
                snapshot={snapshot}
                modelSummary={activeCycloneModel}
                onSaveReport={handleSaveReport}
              />
            )}

            {activePage === 'satellite' && (
              <SatelliteAnalysisPage selectedLocation={selectedLocation} />
            )}

            {activePage === 'map' && (
              <DisasterRiskMapPage
                snapshot={snapshot}
                locations={locations}
                selectedLocation={selectedLocation}
                hospitals={hospitalResult?.hospitals ?? []}
                onSelectLocation={handleSelectLocation}
                onAddAndSelectLocation={handleAddAndSelectLocation}
              />
            )}

            {activePage === 'alerts' && (
              <EarlyWarningsPage
                alerts={alerts}
                onAcknowledge={handleAcknowledgeAlert}
              />
            )}

            {activePage === 'assistant' && (
              <AiAssistantPage
                selectedLocation={selectedLocation}
                snapshot={snapshot}
              />
            )}

            {activePage === 'rescue' && (
              <RescueSupportPage
                selectedLocation={selectedLocation}
                snapshot={snapshot}
                hospitalResult={hospitalResult}
                loadingHospitals={loadingHospitals}
                onRefreshHospitals={() =>
                  void fetchHospitalsForLocation(selectedLocation)
                }
                onSaveReport={handleSaveReport}
              />
            )}

            {activePage === 'history' && (
              <HistoryReportsPage
                snapshot={snapshot}
                models={models}
                onRetrainModels={handleRetrainModels}
                onSaveReport={handleSaveReport}
              />
            )}
          </main>
        </div>

        {/* Clean Minimal Footer */}
        <footer className="border-t border-slate-800/80 bg-[#07090E]/90 px-6 py-3 text-xs text-slate-400">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
            <span>
              ASTRO Satellite Disaster Intelligence System · Decision-Support Platform
            </span>
            <span>
              Data Sources: NASA EONET · NASA GIBS/GPM · NASA FIRMS · Open-Meteo ·
              GloFAS · OpenStreetMap Overpass
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
