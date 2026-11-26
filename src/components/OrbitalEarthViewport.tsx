import { useState } from 'react';
import { MonitoredLocation } from '../types/astro';

interface OrbitalEarthViewportProps {
  location: MonitoredLocation;
  overallRisk: string;
  activeSatellitesCount?: number;
}

export function OrbitalEarthViewport({
  location,
  overallRisk,
}: OrbitalEarthViewportProps) {
  const [cursorCoords, setCursorCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [imgError, setImgError] = useState(false);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const mappedLat = Number((location.lat + (0.5 - ny) * 18).toFixed(2));
    const mappedLon = Number((location.lon + (nx - 0.5) * 28).toFixed(2));
    setCursorCoords({ lat: mappedLat, lon: mappedLon });
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setCursorCoords(null)}
      className="relative h-full min-h-[320px] w-full cursor-crosshair overflow-hidden rounded-lg border border-slate-800/90 bg-[#0A0E18]"
    >
      {!imgError ? (
        <img
          src="/src/assets/images/astro_earth_orbit_1795728540554.jpg"
          alt="Low Earth Orbit observation satellite above planet Earth"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover opacity-85"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-900 via-[#0A1324] to-slate-950" />
      )}

      {/* Measured scrim for legibility */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07090E]/90 via-[#07090E]/20 to-[#07090E]/50" />

      {/* Animated Satellite Orbital Rings SVG Overlay */}
      <svg
        viewBox="0 0 600 340"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <g transform="translate(300 205)">
          <ellipse
            cx="0"
            cy="0"
            rx="240"
            ry="76"
            fill="none"
            stroke="rgba(6, 182, 212, 0.35)"
            strokeWidth="1"
            strokeDasharray="4 6"
          />
          <ellipse
            cx="0"
            cy="0"
            rx="190"
            ry="58"
            fill="none"
            stroke="rgba(59, 130, 246, 0.3)"
            strokeWidth="1"
            transform="rotate(-14)"
          />
          <g className="astro-orbit-slow" style={{ transformOrigin: '0px 0px' }}>
            <circle cx="240" cy="0" r="3.5" fill="#22d3ee" />
            <circle cx="-240" cy="0" r="2.5" fill="#f59e0b" />
          </g>
          <g className="astro-orbit-reverse" style={{ transformOrigin: '0px 0px' }}>
            <circle cx="0" cy="-58" r="3" fill="#60a5fa" />
          </g>
        </g>
      </svg>

      {/* Top HUD Telemetry Strip */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-center justify-between text-xs font-mono text-slate-300">
        <span>ORBITAL TRACK: GPM-CORE / VIIRS S-NPP / SENTINEL-2</span>
        <span>
          {cursorCoords
            ? `PROBE ${cursorCoords.lat.toFixed(2)}°, ${cursorCoords.lon.toFixed(2)}°`
            : `TARGET ${location.lat.toFixed(2)}°, ${location.lon.toFixed(2)}°`}
        </span>
      </div>

      {/* Bottom Sector Summary */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs text-cyan-300">
            ACTIVE GROUND STATION · {location.name.toUpperCase()}
          </p>
          <p className="text-sm text-slate-200">
            {location.region}, {location.country} · Elevation {location.elevationM} m
          </p>
        </div>
        <div className="text-right font-mono text-xs text-slate-300">
          <span>COMPOSITE SECTOR STATUS: </span>
          <span
            className={
              overallRisk === 'High'
                ? 'font-semibold text-rose-400'
                : overallRisk === 'Medium'
                  ? 'font-semibold text-amber-400'
                  : 'font-semibold text-emerald-400'
            }
          >
            {overallRisk.toUpperCase()} RISK
          </span>
        </div>
      </div>
    </div>
  );
}
