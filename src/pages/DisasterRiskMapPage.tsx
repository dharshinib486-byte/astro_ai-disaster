import { Search } from 'lucide-react';
import { useState } from 'react';
import { InteractiveDisasterMap } from '../components/InteractiveDisasterMap';
import { RiskLevelText } from '../components/StatusIndicator';
import {
  IntegratedTelemetrySnapshot,
  MonitoredLocation,
  VerifiedHospital,
} from '../types/astro';

interface DisasterRiskMapPageProps {
  snapshot: IntegratedTelemetrySnapshot | null;
  locations: MonitoredLocation[];
  selectedLocation: MonitoredLocation;
  hospitals: VerifiedHospital[];
  onSelectLocation: (loc: MonitoredLocation) => void;
  onAddAndSelectLocation: (loc: MonitoredLocation) => Promise<void>;
}

export function DisasterRiskMapPage({
  snapshot,
  locations,
  selectedLocation,
  hospitals,
  onSelectLocation,
  onAddAndSelectLocation,
}: DisasterRiskMapPageProps) {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<MonitoredLocation[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(
        `/api/locations/search?q=${encodeURIComponent(query.trim())}`
      );
      const data = (await res.json()) as {
        results?: MonitoredLocation[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? 'Search failed');
      setSearchResults(data.results ?? []);
      if ((data.results ?? []).length === 0) {
        setSearchError(`No locations matched "${query}".`);
      }
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : 'Location search unavailable'
      );
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <p className="font-mono text-xs text-cyan-400">
            MULTI-HAZARD GEOSPATIAL ENGINE · {selectedLocation.name.toUpperCase()}
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-50 sm:text-3xl">
            Interactive Disaster Risk Map
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Combined flood zones, satellite fire hotspots, storm systems, NASA GIBS
            satellite layers, and verified nearby medical facilities.
          </p>
        </div>

        {snapshot && (
          <div className="flex flex-wrap items-center gap-4 font-mono text-xs">
            <span className="text-slate-400">Flood:</span>
            <RiskLevelText level={snapshot.predictions.flood.riskLevel} />
            <span className="text-slate-400">Fire:</span>
            <RiskLevelText level={snapshot.predictions.fire.riskLevel} />
            <span className="text-slate-400">Cyclone:</span>
            <RiskLevelText level={snapshot.predictions.cyclone.riskLevel} />
          </div>
        )}
      </div>

      {/* Location Search & Indian Priority Corridors */}
      <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-800 bg-[#0D121D] p-4 lg:grid-cols-12">
        <form onSubmit={handleSearch} className="flex gap-2 lg:col-span-5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search any city or region (e.g. Madurai, Patna, Tokyo)..."
              className="w-full rounded-md border border-slate-700 bg-[#07090E] py-2 pr-3 pl-9 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="whitespace-nowrap rounded-md bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-50"
          >
            {searching ? 'Searching...' : 'Search'}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-1.5 lg:col-span-7">
          <span className="mr-1 font-mono text-[11px] text-slate-400">SECTORS:</span>
          {locations.slice(0, 7).map((loc) => (
            <button
              key={loc.id}
              type="button"
              onClick={() => onSelectLocation(loc)}
              className={`whitespace-nowrap rounded px-2.5 py-1 text-xs transition-colors ${
                selectedLocation.id === loc.id
                  ? 'bg-cyan-500/20 font-medium text-cyan-300'
                  : 'border border-slate-800 bg-[#07090E] text-slate-300 hover:border-slate-600'
              }`}
            >
              {loc.name}
            </button>
          ))}
        </div>

        {searchError && (
          <p className="text-xs text-rose-400 lg:col-span-12">{searchError}</p>
        )}

        {searchResults.length > 0 && (
          <div className="flex flex-wrap gap-2 border-t border-slate-800 pt-3 lg:col-span-12">
            <span className="font-mono text-xs text-slate-400">SEARCH RESULTS:</span>
            {searchResults.map((resLoc) => (
              <button
                key={resLoc.id}
                type="button"
                onClick={() => {
                  setSearchResults([]);
                  void onAddAndSelectLocation(resLoc);
                }}
                className="rounded border border-cyan-500/40 bg-[#07090E] px-3 py-1 text-xs text-cyan-200 hover:bg-cyan-500/15"
              >
                {resLoc.name}, {resLoc.region} ({resLoc.country})
              </button>
            ))}
          </div>
        )}
      </div>

      <InteractiveDisasterMap
        centerLat={selectedLocation.lat}
        centerLon={selectedLocation.lon}
        locationName={selectedLocation.name}
        floodRisk={snapshot?.predictions.flood.riskLevel}
        fireRisk={snapshot?.predictions.fire.riskLevel}
        cycloneRisk={snapshot?.predictions.cyclone.riskLevel}
        hotspots={snapshot?.fire.hotspots ?? []}
        stormEvents={snapshot?.cyclone.globalStormEvents ?? []}
        hospitals={hospitals}
        monitoredCities={locations}
        onSelectCity={onSelectLocation}
        heightClass="h-[520px]"
      />
    </div>
  );
}
