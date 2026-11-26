import L from 'leaflet';
import { useEffect, useRef, useState } from 'react';
import {
  MonitoredLocation,
  NasaEonetEvent,
  RiskLevel,
  VerifiedHospital,
} from '../types/astro';

export type MapBaseLayer = 'osm-dark' | 'esri-sat' | 'nasa-modis' | 'nasa-gpm';

interface InteractiveDisasterMapProps {
  centerLat: number;
  centerLon: number;
  locationName: string;
  floodRisk?: RiskLevel;
  fireRisk?: RiskLevel;
  cycloneRisk?: RiskLevel;
  hotspots?: Array<{
    id: string;
    title: string;
    lat: number;
    lon: number;
    date: string;
    distanceKm: number;
    source: string;
  }>;
  stormEvents?: NasaEonetEvent[];
  hospitals?: VerifiedHospital[];
  monitoredCities?: MonitoredLocation[];
  onSelectCity?: (loc: MonitoredLocation) => void;
  heightClass?: string;
}

export function InteractiveDisasterMap({
  centerLat,
  centerLon,
  locationName,
  floodRisk,
  fireRisk,
  cycloneRisk,
  hotspots = [],
  stormEvents = [],
  hospitals = [],
  monitoredCities = [],
  onSelectCity,
  heightClass = 'h-[460px]',
}: InteractiveDisasterMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layersGroupRef = useRef<L.LayerGroup | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const overlayLayerRef = useRef<L.TileLayer | null>(null);
  const [baseLayer, setBaseLayer] = useState<MapBaseLayer>('osm-dark');

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [centerLat, centerLon],
      zoom: 7,
      zoomControl: true,
    });

    const overlayGroup = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    layersGroupRef.current = overlayGroup;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layersGroupRef.current = null;
    };
  }, []);

  // Update tile layer when baseLayer changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }
    if (overlayLayerRef.current) {
      map.removeLayer(overlayLayerRef.current);
      overlayLayerRef.current = null;
    }

    const gibsDate = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);

    if (baseLayer === 'esri-sat') {
      tileLayerRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Imagery © Esri / Earthstar Geographics',
          maxZoom: 18,
        }
      ).addTo(map);
    } else if (baseLayer === 'nasa-modis') {
      tileLayerRef.current = L.tileLayer(
        `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/${gibsDate}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,
        {
          attribution: 'NASA GIBS / Worldview MODIS Terra',
          maxZoom: 9,
        }
      ).addTo(map);
    } else if (baseLayer === 'nasa-gpm') {
      tileLayerRef.current = L.tileLayer(
        'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
        {
          attribution: '© OpenStreetMap · © CARTO',
          maxZoom: 19,
        }
      ).addTo(map);
      overlayLayerRef.current = L.tileLayer(
        `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate/default/${gibsDate}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`,
        {
          attribution: 'NASA GPM IMERG Precipitation Overlay',
          maxZoom: 6,
          opacity: 0.72,
        }
      ).addTo(map);
    } else {
      tileLayerRef.current = L.tileLayer(
        'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
        {
          attribution: '© OpenStreetMap · © CARTO',
          maxZoom: 19,
        }
      ).addTo(map);
    }
  }, [baseLayer]);

  // Pan & plot markers when coordinates or data change
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layersGroupRef.current;
    if (!map || !group) return;

    map.setView([centerLat, centerLon], map.getZoom(), { animate: true });
    group.clearLayers();

    const riskColor = (r?: RiskLevel) =>
      r === 'High' ? '#f43f5e' : r === 'Medium' ? '#f59e0b' : '#10b981';

    const worstRisk: RiskLevel =
      floodRisk === 'High' || fireRisk === 'High' || cycloneRisk === 'High'
        ? 'High'
        : floodRisk === 'Medium' || fireRisk === 'Medium' || cycloneRisk === 'Medium'
          ? 'Medium'
          : 'Low';

    // Primary selected sector zone
    L.circle([centerLat, centerLon], {
      radius: 28000,
      color: riskColor(worstRisk),
      weight: 1.5,
      fillColor: riskColor(worstRisk),
      fillOpacity: 0.14,
    })
      .bindPopup(
        `<div style="min-width:190px">
          <strong style="color:#22d3ee">${locationName}</strong><br/>
          <span style="font-size:11px;color:#94a3b8">${centerLat.toFixed(4)}°, ${centerLon.toFixed(4)}°</span><br/>
          <div style="margin-top:6px;font-size:12px">
            Flood: <b>${floodRisk ?? 'N/A'}</b><br/>
            Fire: <b>${fireRisk ?? 'N/A'}</b><br/>
            Cyclone: <b>${cycloneRisk ?? 'N/A'}</b>
          </div>
        </div>`
      )
      .addTo(group);

    L.circleMarker([centerLat, centerLon], {
      radius: 7,
      color: '#ffffff',
      weight: 2,
      fillColor: '#06b6d4',
      fillOpacity: 1,
    }).addTo(group);

    // Other monitored cities
    for (const city of monitoredCities) {
      if (Math.abs(city.lat - centerLat) < 0.01 && Math.abs(city.lon - centerLon) < 0.01) {
        continue;
      }
      const marker = L.circleMarker([city.lat, city.lon], {
        radius: 5,
        color: '#38bdf8',
        weight: 1.5,
        fillColor: '#0ea5e9',
        fillOpacity: 0.7,
      })
        .bindPopup(
          `<div><strong>${city.name}</strong><br/><span style="font-size:11px;color:#94a3b8">${city.region}, ${city.country}</span></div>`
        )
        .addTo(group);
      if (onSelectCity) {
        marker.on('click', () => onSelectCity(city));
      }
    }

    // Fire hotspots
    for (const hs of hotspots) {
      L.circleMarker([hs.lat, hs.lon], {
        radius: 6,
        color: '#fb923c',
        weight: 1.5,
        fillColor: '#f97316',
        fillOpacity: 0.85,
      })
        .bindPopup(
          `<div style="min-width:190px">
            <strong style="color:#fb923c">Thermal / Fire Observation</strong><br/>
            <span>${hs.title}</span><br/>
            <span style="font-size:11px;color:#94a3b8">Source: ${hs.source}<br/>Date: ${hs.date}<br/>Distance: ${hs.distanceKm} km</span>
          </div>`
        )
        .addTo(group);
    }

    // Cyclone / storm events
    for (const st of stormEvents) {
      L.circleMarker([st.lat, st.lon], {
        radius: 8,
        color: '#a78bfa',
        weight: 2,
        fillColor: '#8b5cf6',
        fillOpacity: 0.75,
      })
        .bindPopup(
          `<div style="min-width:190px">
            <strong style="color:#c4b5fd">Cyclone / Severe Storm</strong><br/>
            <span>${st.title}</span><br/>
            <span style="font-size:11px;color:#94a3b8">Source: ${st.source}<br/>Observed: ${st.date}</span>
          </div>`
        )
        .addTo(group);
    }

    // Verified hospitals
    for (const hosp of hospitals) {
      L.circleMarker([hosp.lat, hosp.lon], {
        radius: 5,
        color: '#34d399',
        weight: 1.5,
        fillColor: '#10b981',
        fillOpacity: 0.9,
      })
        .bindPopup(
          `<div style="min-width:190px">
            <strong style="color:#34d399">${hosp.name}</strong><br/>
            <span style="font-size:11px">${hosp.facilityType} · ${hosp.distanceKm} km away</span><br/>
            <span style="font-size:11px;color:#94a3b8">${hosp.address}<br/>Source: ${hosp.source}</span>
          </div>`
        )
        .addTo(group);
    }
  }, [
    centerLat,
    centerLon,
    locationName,
    floodRisk,
    fireRisk,
    cycloneRisk,
    hotspots,
    stormEvents,
    hospitals,
    monitoredCities,
    onSelectCity,
  ]);

  return (
    <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#0D121D]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-2.5">
        <span className="font-mono text-xs text-slate-300">
          GEOSPATIAL LAYER · {centerLat.toFixed(3)}°N, {centerLon.toFixed(3)}°E
        </span>
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#07090E] p-1">
          {(
            [
              { id: 'osm-dark', label: 'Tactical Dark' },
              { id: 'esri-sat', label: 'Satellite Imagery' },
              { id: 'nasa-modis', label: 'NASA MODIS' },
              { id: 'nasa-gpm', label: 'NASA GPM Rain' },
            ] as const
          ).map((layer) => (
            <button
              key={layer.id}
              type="button"
              onClick={() => setBaseLayer(layer.id)}
              className={`whitespace-nowrap shrink-0 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                baseLayer === layer.id
                  ? 'bg-cyan-500/20 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {layer.label}
            </button>
          ))}
        </div>
      </div>

      <div ref={mapContainerRef} className={`${heightClass} w-full`} />

      <div className="flex flex-wrap items-center gap-4 border-t border-slate-800 px-4 py-2 text-xs text-slate-400">
        <span>● Cyan: Active Target</span>
        <span className="text-orange-400">● Orange: Fire Hotspot</span>
        <span className="text-violet-400">● Violet: Storm System</span>
        <span className="text-emerald-400">● Emerald: Verified Hospital</span>
      </div>
    </div>
  );
}
