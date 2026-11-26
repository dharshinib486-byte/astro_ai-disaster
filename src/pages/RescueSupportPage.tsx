import { Download, RefreshCw } from 'lucide-react';
import { InteractiveDisasterMap } from '../components/InteractiveDisasterMap';
import {
  buildPayloadFromSnapshot,
  downloadAstroPdfReport,
} from '../components/PdfReportService';
import { DataStatusText, RiskLevelText } from '../components/StatusIndicator';
import {
  HospitalSearchResult,
  IntegratedTelemetrySnapshot,
  MonitoredLocation,
} from '../types/astro';

interface RescueSupportPageProps {
  selectedLocation: MonitoredLocation;
  snapshot: IntegratedTelemetrySnapshot | null;
  hospitalResult: HospitalSearchResult | null;
  loadingHospitals: boolean;
  onRefreshHospitals: () => void;
  onSaveReport: (category: string) => Promise<void>;
}

const VERIFIED_INDIA_CONTACTS = [
  { agency: 'National Emergency Response System', number: '112', scope: 'All Emergencies' },
  { agency: 'NDMA Disaster Control Room', number: '1078', scope: 'Disaster Response' },
  { agency: 'State Disaster Management Authority', number: '1070', scope: 'State Relief' },
  { agency: 'Emergency Medical / Ambulance', number: '108', scope: 'Medical Dispatch' },
  { agency: 'Fire & Rescue Services', number: '101', scope: 'Fire Suppression' },
];

export function RescueSupportPage({
  selectedLocation,
  snapshot,
  hospitalResult,
  loadingHospitals,
  onRefreshHospitals,
  onSaveReport,
}: RescueSupportPageProps) {
  const handleDownloadImpactPdf = async () => {
    if (!snapshot) return;
    downloadAstroPdfReport(buildPayloadFromSnapshot(snapshot, 'Integrated Rescue'));
    await onSaveReport('Integrated Rescue');
  };

  const priorityOrder = snapshot
    ? [
        {
          hazard: 'Flood Response Sector',
          risk: snapshot.predictions.flood.riskLevel,
          score: snapshot.predictions.flood.probabilities.High,
        },
        {
          hazard: 'Cyclone / Wind Shelter',
          risk: snapshot.predictions.cyclone.riskLevel,
          score: snapshot.predictions.cyclone.probabilities.High,
        },
        {
          hazard: 'Fire Suppression Sector',
          risk: snapshot.predictions.fire.riskLevel,
          score: snapshot.predictions.fire.probabilities.High,
        },
      ].sort((a, b) => b.score - a.score)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <p className="font-mono text-xs text-emerald-400">
            POST-DISASTER COORDINATION · {selectedLocation.name.toUpperCase()}
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-50 sm:text-3xl">
            Rescue Support &amp; Verified Medical Facilities
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-400">
            <DataStatusText status={hospitalResult?.status ?? 'API UNAVAILABLE'} />
            <span>·</span>
            <span>Source: {hospitalResult?.source ?? 'OpenStreetMap Overpass API'}</span>
            {hospitalResult && (
              <>
                <span>·</span>
                <span className="font-mono">
                  Retrieved: {new Date(hospitalResult.retrievedAt).toLocaleString()}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onRefreshHospitals}
            disabled={loadingHospitals}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-700 bg-[#0D121D] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingHospitals ? 'animate-spin' : ''}`} />
            {loadingHospitals ? 'Querying Overpass...' : 'Refresh Hospitals'}
          </button>

          {snapshot && (
            <button
              type="button"
              onClick={() => void handleDownloadImpactPdf()}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400"
            >
              <Download className="h-3.5 w-3.5" />
              Download Impact Report
            </button>
          )}
        </div>
      </div>

      {/* Rescue Coordination Prioritization + Official Helplines */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-800 bg-[#0D121D] p-5 lg:col-span-6">
          <h2 className="mb-3 border-b border-slate-800 pb-2 font-display text-base font-semibold text-slate-100">
            Sector Prioritization Guidance
          </h2>
          {snapshot ? (
            <div className="space-y-3">
              {priorityOrder.map((item, idx) => (
                <div
                  key={item.hazard}
                  className="flex items-center justify-between border-b border-slate-800/70 pb-2 text-xs last:border-b-0"
                >
                  <span className="font-medium text-slate-200">
                    0{idx + 1}. {item.hazard}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-slate-400">
                      P(High) {(item.score * 100).toFixed(1)}%
                    </span>
                    <RiskLevelText level={item.risk} />
                  </div>
                </div>
              ))}
              <p className="pt-1 text-xs text-slate-400">
                Coordinates: {selectedLocation.lat.toFixed(4)}°N,{' '}
                {selectedLocation.lon.toFixed(4)}°E · ASTRO supports human rescue
                coordinators and does not replace official command authorities.
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-400">Sync telemetry to compute sector priority.</p>
          )}
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0D121D] p-5 lg:col-span-6">
          <h2 className="mb-3 border-b border-slate-800 pb-2 font-display text-base font-semibold text-slate-100">
            Official Public Emergency Helplines (India)
          </h2>
          <div className="divide-y divide-slate-800/70 text-xs">
            {VERIFIED_INDIA_CONTACTS.map((c) => (
              <div key={c.number} className="flex items-center justify-between py-2">
                <div>
                  <p className="font-medium text-slate-200">{c.agency}</p>
                  <p className="text-[11px] text-slate-400">{c.scope}</p>
                </div>
                <span className="font-mono text-sm font-semibold text-cyan-300">
                  {c.number}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <InteractiveDisasterMap
        centerLat={selectedLocation.lat}
        centerLon={selectedLocation.lon}
        locationName={selectedLocation.name}
        floodRisk={snapshot?.predictions.flood.riskLevel}
        fireRisk={snapshot?.predictions.fire.riskLevel}
        cycloneRisk={snapshot?.predictions.cyclone.riskLevel}
        hospitals={hospitalResult?.hospitals ?? []}
        heightClass="h-[360px]"
      />

      {/* Verified Hospitals Table */}
      <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#0D121D]">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Nearby Verified Hospitals &amp; Medical Clinics (15 km Radius)
          </h3>
          <span className="font-mono text-xs text-slate-400">
            {hospitalResult?.hospitals.length ?? 0} facilities
          </span>
        </div>

        {hospitalResult?.error && (
          <div className="border-b border-rose-500/30 bg-rose-950/30 px-4 py-3 text-xs text-rose-200">
            {hospitalResult.error}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead className="border-b border-slate-800 bg-[#07090E] text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Facility Name</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5">Distance</th>
                <th className="px-4 py-2.5">Coordinates</th>
                <th className="px-4 py-2.5">Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-slate-300">
              {(hospitalResult?.hospitals ?? []).map((h) => (
                <tr key={h.id}>
                  <td className="px-4 py-2.5 font-sans font-medium text-slate-100">
                    {h.name}
                  </td>
                  <td className="px-4 py-2.5 font-sans">{h.facilityType}</td>
                  <td className="px-4 py-2.5 text-emerald-300">{h.distanceKm} km</td>
                  <td className="px-4 py-2.5">
                    {h.lat.toFixed(4)}°, {h.lon.toFixed(4)}°
                  </td>
                  <td className="px-4 py-2.5 font-sans text-slate-400">
                    {h.emergencyFlag}
                  </td>
                </tr>
              ))}
              {(hospitalResult?.hospitals ?? []).length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                    {loadingHospitals
                      ? 'Querying OpenStreetMap Overpass API...'
                      : 'No verified hospital records loaded for this coordinate radius.'}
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
