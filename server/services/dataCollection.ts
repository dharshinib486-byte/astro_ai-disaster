import {
  CycloneTelemetry,
  FireSatelliteTelemetry,
  FloodRiverTelemetry,
  HospitalSearchResult,
  HourlyForecastPoint,
  MonitoredLocation,
  NasaEonetEvent,
  VerifiedHospital,
  WeatherTelemetry,
} from '../../src/types/astro.js';

const REQUEST_TIMEOUT_MS = 10000;

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1));
}

async function fetchJsonWithTimeout<T>(url: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'User-Agent': 'ASTRO-Disaster-Intelligence/1.0',
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchOpenMeteoWeather(
  lat: number,
  lon: number
): Promise<WeatherTelemetry> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,relative_humidity_2m,precipitation,rain,pressure_msl,wind_speed_10m,wind_gusts_10m` +
    `&hourly=temperature_2m,precipitation_probability,rain,wind_speed_10m,pressure_msl,soil_moisture_0_to_7cm` +
    `&past_days=2&forecast_days=3&timezone=GMT`;

  try {
    interface OpenMeteoResponse {
      current?: {
        time?: string;
        temperature_2m?: number;
        relative_humidity_2m?: number;
        rain?: number;
        precipitation?: number;
        pressure_msl?: number;
        wind_speed_10m?: number;
        wind_gusts_10m?: number;
      };
      hourly?: {
        time: string[];
        temperature_2m: number[];
        precipitation_probability: number[];
        rain: number[];
        wind_speed_10m: number[];
        pressure_msl: number[];
        soil_moisture_0_to_7cm?: Array<number | null>;
      };
    }

    const data = await fetchJsonWithTimeout<OpenMeteoResponse>(url);
    const current = data.current ?? {};
    const hourly = data.hourly;

    let rainfall24hMm = 0;
    let rainfall72hMm = 0;
    let soilMoisture: number | null = null;
    let precipitationProbPct: number | null = null;
    const hourlyForecast: HourlyForecastPoint[] = [];

    if (hourly && hourly.time.length > 0) {
      const nowMs = Date.now();
      let closestIdx = 0;
      let minDiff = Infinity;

      for (let i = 0; i < hourly.time.length; i++) {
        const tMs = new Date(`${hourly.time[i]}Z`).getTime();
        const diff = Math.abs(tMs - nowMs);
        if (diff < minDiff) {
          minDiff = diff;
          closestIdx = i;
        }
      }

      const start24 = Math.max(0, closestIdx - 24);
      for (let i = start24; i <= closestIdx; i++) {
        rainfall24hMm += hourly.rain[i] ?? 0;
      }

      const start72 = Math.max(0, closestIdx - 48);
      const end72 = Math.min(hourly.time.length - 1, closestIdx + 24);
      for (let i = start72; i <= end72; i++) {
        rainfall72hMm += hourly.rain[i] ?? 0;
      }

      soilMoisture = hourly.soil_moisture_0_to_7cm?.[closestIdx] ?? null;
      precipitationProbPct = hourly.precipitation_probability?.[closestIdx] ?? null;

      const forecastEnd = Math.min(hourly.time.length, closestIdx + 24);
      for (let i = closestIdx; i < forecastEnd; i++) {
        hourlyForecast.push({
          time: hourly.time[i],
          rainMm: Number((hourly.rain[i] ?? 0).toFixed(2)),
          precipitationProbPct: hourly.precipitation_probability?.[i] ?? 0,
          windSpeedKmh: Number((hourly.wind_speed_10m?.[i] ?? 0).toFixed(1)),
          pressureHpa: Number((hourly.pressure_msl?.[i] ?? 1013).toFixed(1)),
          temperatureC: Number((hourly.temperature_2m?.[i] ?? 0).toFixed(1)),
        });
      }
    }

    return {
      source: 'Open-Meteo Meteorological API (api.open-meteo.com)',
      status: 'LIVE',
      observedAt: current.time ? `${current.time}Z` : new Date().toISOString(),
      temperatureC: current.temperature_2m ?? null,
      humidityPct: current.relative_humidity_2m ?? null,
      windSpeedKmh: current.wind_speed_10m ?? null,
      windGustsKmh: current.wind_gusts_10m ?? null,
      pressureHpa: current.pressure_msl ?? null,
      rainfall1hMm: current.rain ?? current.precipitation ?? 0,
      rainfall24hMm: Number(rainfall24hMm.toFixed(2)),
      rainfall72hMm: Number(rainfall72hMm.toFixed(2)),
      precipitationProbPct,
      soilMoisture: soilMoisture !== null ? Number(soilMoisture.toFixed(3)) : null,
      hourlyForecast,
    };
  } catch (err) {
    return {
      source: 'Open-Meteo Meteorological API',
      status: 'API UNAVAILABLE',
      observedAt: new Date().toISOString(),
      temperatureC: null,
      humidityPct: null,
      windSpeedKmh: null,
      windGustsKmh: null,
      pressureHpa: null,
      rainfall1hMm: null,
      rainfall24hMm: null,
      rainfall72hMm: null,
      precipitationProbPct: null,
      soilMoisture: null,
      hourlyForecast: [],
      error: err instanceof Error ? err.message : 'Weather upstream request failed',
    };
  }
}

export async function fetchGloFASRiverFlood(
  lat: number,
  lon: number
): Promise<FloodRiverTelemetry> {
  const url =
    `https://flood-api.open-meteo.com/v1/flood?latitude=${lat}&longitude=${lon}` +
    `&daily=river_discharge,river_discharge_mean,river_discharge_max&forecast_days=3`;

  try {
    interface GloFASResponse {
      daily?: {
        time: string[];
        river_discharge?: Array<number | null>;
        river_discharge_mean?: Array<number | null>;
        river_discharge_max?: Array<number | null>;
      };
    }

    const data = await fetchJsonWithTimeout<GloFASResponse>(url);
    const discharge = data.daily?.river_discharge?.[0] ?? null;
    const mean = data.daily?.river_discharge_mean?.[0] ?? null;
    const max = data.daily?.river_discharge_max?.[0] ?? null;

    const ratio =
      discharge !== null && mean !== null && mean > 0
        ? Number((discharge / mean).toFixed(2))
        : discharge !== null
          ? 1.0
          : null;

    return {
      source: 'Open-Meteo GloFAS River Flood API (Copernicus EFAS/GloFAS)',
      status: discharge !== null ? 'LIVE' : 'API UNAVAILABLE',
      observedAt: data.daily?.time?.[0]
        ? `${data.daily.time[0]}T00:00:00Z`
        : new Date().toISOString(),
      riverDischargeM3s: discharge !== null ? Number(discharge.toFixed(2)) : null,
      riverDischargeMeanM3s: mean !== null ? Number(mean.toFixed(2)) : null,
      riverDischargeMaxM3s: max !== null ? Number(max.toFixed(2)) : null,
      dischargeRatio: ratio,
      error: discharge === null ? 'No river channel cell mapped at exact coordinates' : undefined,
    };
  } catch (err) {
    return {
      source: 'Open-Meteo GloFAS River Flood API',
      status: 'API UNAVAILABLE',
      observedAt: new Date().toISOString(),
      riverDischargeM3s: null,
      riverDischargeMeanM3s: null,
      riverDischargeMaxM3s: null,
      dischargeRatio: null,
      error: err instanceof Error ? err.message : 'River flood upstream request failed',
    };
  }
}

interface EonetApiResponse {
  events?: Array<{
    id: string;
    title: string;
    link: string;
    categories: Array<{ id: string; title: string }>;
    sources?: Array<{ id: string; url: string }>;
    geometry: Array<{
      date: string;
      type: string;
      coordinates: number[] | number[][][];
    }>;
  }>;
}

export async function fetchNasaEonetEvents(
  targetLat: number,
  targetLon: number
): Promise<{
  status: 'LIVE' | 'API UNAVAILABLE';
  observedAt: string;
  events: NasaEonetEvent[];
  error?: string;
}> {
  const url = 'https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=80';
  try {
    const data = await fetchJsonWithTimeout<EonetApiResponse>(url);
    const events: NasaEonetEvent[] = [];

    for (const ev of data.events ?? []) {
      const latestGeo = ev.geometry?.[ev.geometry.length - 1];
      if (!latestGeo || latestGeo.type !== 'Point') continue;
      const coords = latestGeo.coordinates as number[];
      if (coords.length < 2) continue;

      const lon = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      const cat = ev.categories?.[0] ?? { id: 'unknown', title: 'Natural Event' };
      events.push({
        id: ev.id,
        title: ev.title,
        category: cat.title,
        categoryId: cat.id,
        lat,
        lon,
        date: latestGeo.date,
        link: ev.link,
        distanceKm: haversineKm(targetLat, targetLon, lat, lon),
        source: ev.sources?.[0]?.id
          ? `NASA EONET v3 (${ev.sources[0].id})`
          : 'NASA EONET v3',
      });
    }

    events.sort((a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999));

    return {
      status: 'LIVE',
      observedAt: new Date().toISOString(),
      events,
    };
  } catch (err) {
    return {
      status: 'API UNAVAILABLE',
      observedAt: new Date().toISOString(),
      events: [],
      error: err instanceof Error ? err.message : 'NASA EONET API unreachable',
    };
  }
}

export async function fetchFireSatelliteTelemetry(
  lat: number,
  lon: number,
  eonetResult: Awaited<ReturnType<typeof fetchNasaEonetEvents>>
): Promise<FireSatelliteTelemetry> {
  const firmsKey = process.env.FIRMS_MAP_KEY?.trim();
  const fireHotspots: FireSatelliteTelemetry['hotspots'] = [];
  let firmsStatus: FireSatelliteTelemetry['firmsStatus'] = 'API UNAVAILABLE';
  let firmsMessage =
    'FIRMS_MAP_KEY not configured in environment; displaying live wildfire observations from NASA EONET v3.';

  if (firmsKey) {
    const minLon = Math.max(-180, lon - 2.2).toFixed(2);
    const minLat = Math.max(-90, lat - 2.2).toFixed(2);
    const maxLon = Math.min(180, lon + 2.2).toFixed(2);
    const maxLat = Math.min(90, lat + 2.2).toFixed(2);
    const firmsUrl = `https://firms.modaps.eosdis.nasa.gov/api/area/csv/${encodeURIComponent(
      firmsKey
    )}/VIIRS_SNPP_NRT/${minLon},${minLat},${maxLon},${maxLat}/2`;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      const res = await fetch(firmsUrl, { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        const csv = await res.text();
        const lines = csv.trim().split('\n');
        if (lines.length > 1) {
          const headers = lines[0].split(',');
          const latIdx = headers.indexOf('latitude');
          const lonIdx = headers.indexOf('longitude');
          const brightIdx = headers.indexOf('bright_ti4');
          const dateIdx = headers.indexOf('acq_date');
          const timeIdx = headers.indexOf('acq_time');
          const confIdx = headers.indexOf('confidence');

          for (let i = 1; i < Math.min(lines.length, 60); i++) {
            const cols = lines[i].split(',');
            const fLat = Number(cols[latIdx]);
            const fLon = Number(cols[lonIdx]);
            if (Number.isFinite(fLat) && Number.isFinite(fLon)) {
              fireHotspots.push({
                id: `firms-${i}-${fLat.toFixed(3)}`,
                title: `VIIRS Thermal Hotspot (${cols[brightIdx] ?? '?'} K)`,
                lat: fLat,
                lon: fLon,
                date: `${cols[dateIdx] ?? ''} ${cols[timeIdx] ?? ''} UTC`,
                distanceKm: haversineKm(lat, lon, fLat, fLon),
                source: 'NASA FIRMS VIIRS S-NPP NRT',
                brightnessK: Number(cols[brightIdx]) || undefined,
                confidence: cols[confIdx] ?? 'nominal',
              });
            }
          }
        }
        firmsStatus = 'NEAR-REAL-TIME';
        firmsMessage = `Connected to NASA FIRMS VIIRS S-NPP NRT (${fireHotspots.length} detections in ±2.2° bounding box).`;
      } else {
        firmsMessage = `NASA FIRMS API returned HTTP ${res.status}; using NASA EONET wildfire stream.`;
      }
    } catch (err) {
      firmsMessage = `NASA FIRMS request failed (${err instanceof Error ? err.message : 'timeout'}); using NASA EONET wildfire stream.`;
    }
  }

  const wildfireEvents = eonetResult.events.filter((e) => e.categoryId === 'wildfires');
  for (const ev of wildfireEvents.slice(0, 35)) {
    fireHotspots.push({
      id: ev.id,
      title: ev.title,
      lat: ev.lat,
      lon: ev.lon,
      date: ev.date,
      distanceKm: ev.distanceKm ?? haversineKm(lat, lon, ev.lat, ev.lon),
      source: ev.source,
    });
  }

  fireHotspots.sort((a, b) => a.distanceKm - b.distanceKm);
  const nearbyCount = fireHotspots.filter((h) => h.distanceKm <= 250).length;

  return {
    source: firmsKey
      ? 'NASA FIRMS VIIRS NRT + NASA EONET v3'
      : 'NASA EONET v3 Wildfire Satellite Events',
    status:
      firmsStatus === 'NEAR-REAL-TIME'
        ? 'NEAR-REAL-TIME'
        : eonetResult.status === 'LIVE'
          ? 'LIVE'
          : 'API UNAVAILABLE',
    firmsConfigured: Boolean(firmsKey),
    firmsStatus,
    firmsMessage,
    observedAt: eonetResult.observedAt,
    nearbyHotspotsCount: nearbyCount,
    globalFireEventsCount: wildfireEvents.length,
    hotspots: fireHotspots,
    error: eonetResult.error,
  };
}

export function buildCycloneTelemetry(
  weather: WeatherTelemetry,
  eonetResult: Awaited<ReturnType<typeof fetchNasaEonetEvents>>
): CycloneTelemetry {
  const stormEvents = eonetResult.events.filter((e) => e.categoryId === 'severeStorms');
  const nearbyStormEvents = stormEvents.filter((e) => (e.distanceKm ?? 9999) <= 1200);
  const pressureDropHpa =
    weather.pressureHpa !== null
      ? Number(Math.max(0, 1013 - weather.pressureHpa).toFixed(1))
      : null;

  return {
    source: 'NASA EONET v3 Severe Storms + Open-Meteo Barometric Telemetry',
    status:
      eonetResult.status === 'LIVE' && weather.status === 'LIVE'
        ? 'LIVE'
        : weather.status === 'LIVE' || eonetResult.status === 'LIVE'
          ? 'LIVE'
          : 'API UNAVAILABLE',
    observedAt: eonetResult.observedAt,
    activeStormEventsCount: stormEvents.length,
    nearbyStormEvents,
    globalStormEvents: stormEvents.slice(0, 20),
    pressureDropHpa,
    error: eonetResult.error ?? weather.error,
  };
}

export async function searchLocationsByName(query: string): Promise<MonitoredLocation[]> {
  const clean = query.trim();
  if (!clean) return [];

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    clean
  )}&count=8&language=en&format=json`;

  interface GeoResponse {
    results?: Array<{
      id: number;
      name: string;
      latitude: number;
      longitude: number;
      elevation?: number;
      country?: string;
      admin1?: string;
    }>;
  }

  const data = await fetchJsonWithTimeout<GeoResponse>(url);
  return (data.results ?? []).map((item) => ({
    id: `geo-${item.id}`,
    name: item.name,
    region: item.admin1 ?? item.country ?? 'Global',
    country: item.country ?? 'Unknown',
    lat: Number(item.latitude.toFixed(4)),
    lon: Number(item.longitude.toFixed(4)),
    elevationM: Math.round(item.elevation ?? 20),
    coastal: Math.round(item.elevation ?? 20) <= 25,
    notes: 'Geocoded via Open-Meteo Geospatial Registry',
  }));
}

export async function fetchVerifiedHospitals(
  lat: number,
  lon: number,
  radiusMeters = 15000
): Promise<HospitalSearchResult> {
  const safeRadius = Math.min(Math.max(radiusMeters, 3000), 30000);
  const query = `[out:json][timeout:10];(node["amenity"="hospital"](around:${safeRadius},${lat},${lon});way["amenity"="hospital"](around:${safeRadius},${lat},${lon});node["amenity"="clinic"](around:${safeRadius},${lat},${lon}););out center 25;`;

  const endpoints = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ];

  interface OverpassResponse {
    elements?: Array<{
      id: number;
      type: string;
      lat?: number;
      lon?: number;
      center?: { lat: number; lon: number };
      tags?: Record<string, string>;
    }>;
  }

  let lastError = 'Overpass API unreachable';
  for (const endpoint of endpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 11000);
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'ASTRO-Disaster-Intelligence/1.0',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!res.ok) {
        lastError = `HTTP ${res.status} from ${endpoint}`;
        continue;
      }

      const data = (await res.json()) as OverpassResponse;
      const hospitals: VerifiedHospital[] = [];

      for (const el of data.elements ?? []) {
        const hLat = el.lat ?? el.center?.lat;
        const hLon = el.lon ?? el.center?.lon;
        if (hLat === undefined || hLon === undefined) continue;
        const tags = el.tags ?? {};
        const name = tags.name || tags['name:en'];
        if (!name) continue;

        const addressParts = [
          tags['addr:street'],
          tags['addr:suburb'],
          tags['addr:city'],
        ].filter(Boolean);

        hospitals.push({
          id: `${el.type}-${el.id}`,
          name,
          facilityType: tags.amenity === 'clinic' ? 'Medical Clinic' : 'Hospital',
          lat: Number(hLat.toFixed(5)),
          lon: Number(hLon.toFixed(5)),
          distanceKm: haversineKm(lat, lon, hLat, hLon),
          address:
            addressParts.length > 0
              ? addressParts.join(', ')
              : `Lat ${hLat.toFixed(4)}, Lon ${hLon.toFixed(4)}`,
          emergencyFlag:
            tags.emergency === 'yes'
              ? '24/7 Emergency Tagged'
              : tags.healthcare || 'Verified OSM Facility',
          source: 'OpenStreetMap Overpass API',
        });
      }

      hospitals.sort((a, b) => a.distanceKm - b.distanceKm);

      return {
        status: 'LIVE',
        source: `OpenStreetMap Overpass API (${new URL(endpoint).hostname})`,
        retrievedAt: new Date().toISOString(),
        hospitals: hospitals.slice(0, 20),
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Network error';
    }
  }

  return {
    status: 'API UNAVAILABLE',
    source: 'OpenStreetMap Overpass API',
    retrievedAt: new Date().toISOString(),
    hospitals: [],
    error: `Unable to retrieve verified facilities right now (${lastError}). Use official 108/112 emergency dispatch.`,
  };
}
