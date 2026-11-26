import { GoogleGenAI, Type } from '@google/genai';
import {
  IntegratedTelemetrySnapshot,
  MonitoredLocation,
  RiskLevel,
} from '../../src/types/astro.js';
import { OFFICIAL_EMERGENCY_CONTACTS } from '../config.js';
import {
  insertAlertIfNew,
  insertObservation,
  insertPrediction,
  insertSatelliteAnalysis,
  listAlerts,
  listObservations,
  listPredictions,
  listReports,
} from '../database.js';
import {
  predictCycloneRisk,
  predictFireRisk,
  predictFloodRisk,
} from '../ml/modelManager.js';
import {
  buildCycloneTelemetry,
  fetchFireSatelliteTelemetry,
  fetchGloFASRiverFlood,
  fetchNasaEonetEvents,
  fetchOpenMeteoWeather,
  fetchVerifiedHospitals,
} from './dataCollection.js';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function highestRisk(levels: RiskLevel[]): RiskLevel {
  if (levels.includes('High')) return 'High';
  if (levels.includes('Medium')) return 'Medium';
  return 'Low';
}

export async function runIntegratedAssessment(
  location: MonitoredLocation
): Promise<IntegratedTelemetrySnapshot> {
  const [weather, riverFlood, eonetResult] = await Promise.all([
    fetchOpenMeteoWeather(location.lat, location.lon),
    fetchGloFASRiverFlood(location.lat, location.lon),
    fetchNasaEonetEvents(location.lat, location.lon),
  ]);

  const fire = await fetchFireSatelliteTelemetry(location.lat, location.lon, eonetResult);
  const cyclone = buildCycloneTelemetry(weather, eonetResult);

  const floodPred = predictFloodRisk(location, weather, riverFlood);
  const firePred = predictFireRisk(location, weather, fire);
  const cyclonePred = predictCycloneRisk(location, weather, cyclone);

  const lastSyncAt = new Date().toISOString();

  // Persist actual telemetry observation to SQLite
  insertObservation({
    locationName: location.name,
    lat: location.lat,
    lon: location.lon,
    source: `${weather.source} | ${fire.source}`,
    dataStatus: weather.status,
    rainfall24hMm: weather.rainfall24hMm,
    riverDischargeM3s: riverFlood.riverDischargeM3s,
    temperatureC: weather.temperatureC,
    humidityPct: weather.humidityPct,
    windSpeedKmh: weather.windSpeedKmh,
    pressureHpa: weather.pressureHpa,
    fireHotspotsCount: fire.nearbyHotspotsCount,
    cycloneEventsCount: cyclone.nearbyStormEvents.length,
    observedAt: weather.observedAt,
  });

  // Persist ML predictions & generate internal early-warning alerts for Medium/High risks
  const preds = [
    { pred: floodPred, source: `${weather.source} + ${riverFlood.source}`, official: 'Central Water Commission (CWC) / IMD Flood Advisories' },
    { pred: firePred, source: `${weather.source} + ${fire.source}`, official: 'Forest Survey of India (FSI) / NASA FIRMS Active Fire Alerts' },
    { pred: cyclonePred, source: cyclone.source, official: 'India Meteorological Department (IMD RSMC New Delhi) Cyclone Bulletins' },
  ];

  for (const item of preds) {
    if (item.pred.sufficientData) {
      insertPrediction({
        locationName: location.name,
        hazardType: item.pred.hazardType,
        riskLevel: item.pred.riskLevel,
        confidence: item.pred.confidence,
        probLow: item.pred.probabilities.Low,
        probMedium: item.pred.probabilities.Medium,
        probHigh: item.pred.probabilities.High,
        modelVersion: item.pred.modelVersion,
        dataStatus: item.pred.dataStatus,
        explanation: item.pred.explanation,
      });

      if (item.pred.riskLevel === 'High' || item.pred.riskLevel === 'Medium') {
        insertAlertIfNew({
          disasterType: item.pred.hazardType,
          locationName: location.name,
          lat: location.lat,
          lon: location.lon,
          riskLevel: item.pred.riskLevel,
          dataSource: item.source,
          dataStatus: item.pred.dataStatus,
          explanation: `${item.pred.explanation} [AI Decision-Support Estimate — verify with official authorities]`,
          officialReference: item.official,
          observedAt: weather.observedAt,
        });
      }
    }
  }

  const appMode =
    weather.status === 'LIVE' || eonetResult.status === 'LIVE'
      ? 'LIVE DATA MODE'
      : 'HISTORICAL DATA MODE';

  return {
    location,
    appMode,
    lastSyncAt,
    weather,
    riverFlood,
    fire,
    cyclone,
    predictions: {
      flood: floodPred,
      fire: firePred,
      cyclone: cyclonePred,
    },
    overallRisk: highestRisk([
      floodPred.riskLevel,
      firePred.riskLevel,
      cyclonePred.riskLevel,
    ]),
    systemStatus: {
      weatherApi: weather.status,
      floodApi: riverFlood.status,
      nasaEonetApi: eonetResult.status,
      nasaFirmsApi: fire.firmsStatus,
      database: 'CONNECTED',
      mlModelsLoaded: 3,
      geminiAgentConfigured: Boolean(getGeminiClient()),
    },
  };
}

export function runDemoSimulation(
  location: MonitoredLocation,
  hazardScenario: 'flood' | 'fire' | 'cyclone'
): IntegratedTelemetrySnapshot {
  const now = new Date().toISOString();

  const scenarioWeather = {
    flood: {
      temp: 26.4,
      humidity: 95,
      wind: 34,
      gusts: 52,
      pressure: 1002,
      rain1h: 22.5,
      rain24h: 168.4,
      rain72h: 294.0,
      soil: 0.51,
      discharge: 1840,
      dischargeMean: 560,
      hotspots: 0,
      storms: 0,
    },
    fire: {
      temp: 42.1,
      humidity: 16,
      wind: 36,
      gusts: 54,
      pressure: 1006,
      rain1h: 0,
      rain24h: 0,
      rain72h: 0,
      soil: 0.08,
      discharge: 45,
      dischargeMean: 70,
      hotspots: 3,
      storms: 0,
    },
    cyclone: {
      temp: 28.2,
      humidity: 91,
      wind: 98,
      gusts: 132,
      pressure: 968,
      rain1h: 18.0,
      rain24h: 124.0,
      rain72h: 196.0,
      soil: 0.44,
      discharge: 920,
      dischargeMean: 420,
      hotspots: 0,
      storms: 1,
    },
  }[hazardScenario];

  const weather = {
    source: `ASTRO Scenario Simulator (${hazardScenario.toUpperCase()})`,
    status: 'DEMO DATA' as const,
    observedAt: now,
    temperatureC: scenarioWeather.temp,
    humidityPct: scenarioWeather.humidity,
    windSpeedKmh: scenarioWeather.wind,
    windGustsKmh: scenarioWeather.gusts,
    pressureHpa: scenarioWeather.pressure,
    rainfall1hMm: scenarioWeather.rain1h,
    rainfall24hMm: scenarioWeather.rain24h,
    rainfall72hMm: scenarioWeather.rain72h,
    precipitationProbPct: hazardScenario === 'fire' ? 5 : 92,
    soilMoisture: scenarioWeather.soil,
    hourlyForecast: Array.from({ length: 12 }, (_, idx) => ({
      time: new Date(Date.now() + idx * 3600_000).toISOString().slice(0, 16),
      rainMm: Number((scenarioWeather.rain1h * (1 - idx * 0.05)).toFixed(1)),
      precipitationProbPct: hazardScenario === 'fire' ? 5 : 85,
      windSpeedKmh: Number((scenarioWeather.wind * (1 - idx * 0.02)).toFixed(1)),
      pressureHpa: scenarioWeather.pressure + idx * 0.6,
      temperatureC: scenarioWeather.temp,
    })),
  };

  const riverFlood = {
    source: 'ASTRO Scenario Simulator (GloFAS Proxy)',
    status: 'DEMO DATA' as const,
    observedAt: now,
    riverDischargeM3s: scenarioWeather.discharge,
    riverDischargeMeanM3s: scenarioWeather.dischargeMean,
    riverDischargeMaxM3s: scenarioWeather.discharge * 1.25,
    dischargeRatio: Number(
      (scenarioWeather.discharge / scenarioWeather.dischargeMean).toFixed(2)
    ),
  };

  const fire = {
    source: 'ASTRO Scenario Simulator (Thermal Proxy)',
    status: 'DEMO DATA' as const,
    firmsConfigured: Boolean(process.env.FIRMS_MAP_KEY),
    firmsStatus: 'DEMO DATA' as const,
    firmsMessage: 'Simulated demonstration scenario active — NOT live satellite observations.',
    observedAt: now,
    nearbyHotspotsCount: scenarioWeather.hotspots,
    globalFireEventsCount: scenarioWeather.hotspots,
    hotspots:
      scenarioWeather.hotspots > 0
        ? Array.from({ length: scenarioWeather.hotspots }, (_, i) => ({
            id: `demo-fire-${i + 1}`,
            title: `DEMO Thermal Hotspot #${i + 1} (${location.name} Sector)`,
            lat: Number((location.lat + (i - 1) * 0.08).toFixed(4)),
            lon: Number((location.lon + (i - 1) * 0.09).toFixed(4)),
            date: now,
            distanceKm: Number((8 + i * 11).toFixed(1)),
            source: 'DEMO DATA (Simulated VIIRS)',
            brightnessK: 342 + i * 7,
            confidence: 'demo',
          }))
        : [],
  };

  const cyclone = {
    source: 'ASTRO Scenario Simulator (Cyclone Proxy)',
    status: 'DEMO DATA' as const,
    observedAt: now,
    activeStormEventsCount: scenarioWeather.storms,
    nearbyStormEvents:
      scenarioWeather.storms > 0
        ? [
            {
              id: 'demo-cyclone-1',
              title: `DEMO Tropical Disturbance near ${location.name}`,
              category: 'Severe Storms',
              categoryId: 'severeStorms',
              lat: Number((location.lat + 0.65).toFixed(4)),
              lon: Number((location.lon + 1.15).toFixed(4)),
              date: now,
              link: 'https://eonet.gsfc.nasa.gov/',
              distanceKm: 142,
              source: 'DEMO DATA',
            },
          ]
        : [],
    globalStormEvents: [],
    pressureDropHpa: Number(Math.max(0, 1013 - scenarioWeather.pressure).toFixed(1)),
  };

  const floodPred = predictFloodRisk(location, weather, riverFlood, 'DEMO DATA');
  const firePred = predictFireRisk(location, weather, fire, 'DEMO DATA');
  const cyclonePred = predictCycloneRisk(location, weather, cyclone, 'DEMO DATA');

  return {
    location,
    appMode: 'DEMO MODE',
    lastSyncAt: now,
    weather,
    riverFlood,
    fire,
    cyclone,
    predictions: {
      flood: floodPred,
      fire: firePred,
      cyclone: cyclonePred,
    },
    overallRisk: highestRisk([
      floodPred.riskLevel,
      firePred.riskLevel,
      cyclonePred.riskLevel,
    ]),
    systemStatus: {
      weatherApi: 'DEMO DATA',
      floodApi: 'DEMO DATA',
      nasaEonetApi: 'DEMO DATA',
      nasaFirmsApi: 'DEMO DATA',
      database: 'CONNECTED',
      mlModelsLoaded: 3,
      geminiAgentConfigured: Boolean(getGeminiClient()),
    },
  };
}

export async function chatWithDisasterAssistant(params: {
  question: string;
  location: MonitoredLocation;
  latestSnapshot?: IntegratedTelemetrySnapshot | null;
}): Promise<{ answer: string; groundedSources: string[] }> {
  const ai = getGeminiClient();

  // Gather actual SQLite state + live hospital query if user asks about hospitals
  const alerts = listAlerts(12);
  const recentObs = listObservations(8);
  const recentPreds = listPredictions(12);
  const reports = listReports(8);

  const lowerQ = params.question.toLowerCase();
  const wantsHospitals =
    lowerQ.includes('hospital') ||
    lowerQ.includes('medical') ||
    lowerQ.includes('clinic') ||
    lowerQ.includes('rescue') ||
    lowerQ.includes('emergency');

  const hospitalData = wantsHospitals
    ? await fetchVerifiedHospitals(params.location.lat, params.location.lon, 15000)
    : null;

  const groundedContext = {
    selectedLocation: params.location,
    liveTelemetrySnapshot: params.latestSnapshot ?? 'No live snapshot synced for this session yet.',
    recentDatabaseAlerts: alerts,
    recentDatabaseObservations: recentObs,
    recentDatabasePredictions: recentPreds,
    recentGeneratedReports: reports.map((r) => ({
      reportCode: r.reportCode,
      title: r.title,
      category: r.disasterCategory,
      location: r.locationName,
      riskLevel: r.riskLevel,
      createdAt: r.createdAt,
    })),
    verifiedHospitalsQuery: hospitalData,
    officialEmergencyContacts: OFFICIAL_EMERGENCY_CONTACTS,
  };

  const sourcesUsed = [
    'ASTRO SQLite Database (Observations, ML Predictions, Alerts, Reports)',
    ...(params.latestSnapshot
      ? [
          params.latestSnapshot.weather.source,
          params.latestSnapshot.riverFlood.source,
          params.latestSnapshot.fire.source,
        ]
      : []),
    ...(hospitalData ? [hospitalData.source] : []),
  ];

  if (!ai) {
    // Deterministic grounded fallback when GEMINI_API_KEY is not set
    const snap = params.latestSnapshot;
    const lines: string[] = [
      `ASTRO Grounded Telemetry Summary for ${params.location.name} (${params.location.region}):`,
    ];
    if (snap) {
      lines.push(
        `• Flood Risk: ${snap.predictions.flood.riskLevel} (${Math.round(snap.predictions.flood.confidence * 100)}% confidence, ${snap.predictions.flood.dataStatus}) — 24h Rain: ${snap.weather.rainfall24hMm ?? 'Unavailable'} mm, River Discharge: ${snap.riverFlood.riverDischargeM3s ?? 'Unavailable'} m³/s.`
      );
      lines.push(
        `• Forest Fire Risk: ${snap.predictions.fire.riskLevel} (${snap.predictions.fire.dataStatus}) — Temp: ${snap.weather.temperatureC ?? 'Unavailable'}°C, RH: ${snap.weather.humidityPct ?? 'Unavailable'}%, Nearby Satellite Hotspots: ${snap.fire.nearbyHotspotsCount}.`
      );
      lines.push(
        `• Cyclone Synoptic Risk: ${snap.predictions.cyclone.riskLevel} (${snap.predictions.cyclone.dataStatus}) — Pressure: ${snap.weather.pressureHpa ?? 'Unavailable'} hPa, Wind: ${snap.weather.windSpeedKmh ?? 'Unavailable'} km/h, Active NASA EONET Storms: ${snap.cyclone.activeStormEventsCount} global / ${snap.cyclone.nearbyStormEvents.length} regional.`
      );
    } else {
      lines.push('Live telemetry has not been synced yet for this location. Click "Sync Telemetry" to retrieve live API observations.');
    }
    if (hospitalData) {
      if (hospitalData.hospitals.length > 0) {
        lines.push(
          `• Verified Nearby Hospitals (${hospitalData.source}): ${hospitalData.hospitals
            .slice(0, 4)
            .map((h) => `${h.name} (${h.distanceKm} km)`)
            .join(', ')}.`
        );
      } else {
        lines.push(`• Hospitals: ${hospitalData.error ?? 'None returned by Overpass API.'}`);
      }
    }
    lines.push(
      'Note: GEMINI_API_KEY is not configured on the server, so this response was generated directly from ASTRO’s deterministic telemetry database without LLM prose.'
    );
    return {
      answer: lines.join('\n'),
      groundedSources: sourcesUsed,
    };
  }

  const systemInstruction = `You are the ASTRO AI Disaster Assistant, connected directly to ASTRO's real database, trained ML models, and live satellite/weather APIs.
STRICT GROUNDING RULES:
1. Answer ONLY using facts present in the provided ASTRO_TELEMETRY_CONTEXT JSON.
2. NEVER invent live satellite observations, coordinates, rainfall numbers, cyclone paths, hospital names, phone numbers, or alerts not present in the context.
3. If live data for a requested item is unavailable or marked "API UNAVAILABLE", explicitly tell the user it is unavailable.
4. Clearly distinguish between satellite-observed events (e.g., NASA EONET/FIRMS), AI ML risk estimates, and official government warnings (IMD/CWC/NDMA).
5. Remind users that ASTRO is a decision-support tool and cannot replace official emergency authorities.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `ASTRO_TELEMETRY_CONTEXT:\n${JSON.stringify(groundedContext, null, 2)}\n\nUSER QUESTION:\n${params.question}`,
    config: {
      systemInstruction,
    },
  });

  return {
    answer:
      response.text?.trim() ||
      'Unable to synthesize response from ASTRO telemetry.',
    groundedSources: sourcesUsed,
  };
}

export async function analyzeSatelliteImage(params: {
  filename: string;
  locationName: string;
  imageBase64: string;
  mimeType: string;
  spectralMetrics: {
    waterIndexPct: number;
    thermalAnomalyPct: number;
    cloudDensityPct: number;
    vegetationPct: number;
  };
}) {
  const ai = getGeminiClient();
  let dominantHazard = 'Baseline Monitoring';
  let aiSummary = '';
  let dataStatus: 'LIVE' | 'HISTORICAL' = 'HISTORICAL';

  if (
    params.spectralMetrics.thermalAnomalyPct >=
      params.spectralMetrics.waterIndexPct &&
    params.spectralMetrics.thermalAnomalyPct > 8
  ) {
    dominantHazard = 'Thermal / Fire Signature';
  } else if (params.spectralMetrics.waterIndexPct > 18) {
    dominantHazard = 'Surface Water / Flood Signature';
  } else if (params.spectralMetrics.cloudDensityPct > 45) {
    dominantHazard = 'Dense Cyclonic / Storm Cloud Cover';
  }

  if (ai) {
    try {
      const cleanBase64 = params.imageBase64.replace(/^data:[^;]+;base64,/, '');
      const resp = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: params.mimeType || 'image/jpeg',
                data: cleanBase64,
              },
            },
            {
              text: `Analyze this Earth observation / satellite image associated with sector "${params.locationName}".
Computed pixel spectral proxies from preprocessing:
- Blue-Water Surface Proxy: ${params.spectralMetrics.waterIndexPct}%
- Red/Thermal Anomaly Proxy: ${params.spectralMetrics.thermalAnomalyPct}%
- High-Albedo Cloud Density: ${params.spectralMetrics.cloudDensityPct}%
- Vegetation Cover Proxy: ${params.spectralMetrics.vegetationPct}%

Provide a concise scientific assessment identifying visible floodwater inundation, smoke/thermal burn scars, or organized cyclonic cloud bands, plus image-analysis limitations (do not fabricate exact lat/lon coordinates unless visible).`,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              dominantHazard: { type: Type.STRING },
              summary: { type: Type.STRING },
            },
          },
        },
      });
      const parsed = JSON.parse(resp.text || '{}') as {
        dominantHazard?: string;
        summary?: string;
      };
      if (parsed.dominantHazard) dominantHazard = parsed.dominantHazard;
      if (parsed.summary) aiSummary = parsed.summary;
      dataStatus = 'LIVE';
    } catch (err) {
      aiSummary = `Pixel spectral preprocessing completed (${dominantHazard}). Gemini Vision interpretation unavailable: ${
        err instanceof Error ? err.message : 'API error'
      }.`;
    }
  } else {
    aiSummary = `Pixel spectral preprocessing completed for ${params.locationName}. Dominant computed optical signature: ${dominantHazard} (Water ${params.spectralMetrics.waterIndexPct}%, Thermal ${params.spectralMetrics.thermalAnomalyPct}%, Cloud ${params.spectralMetrics.cloudDensityPct}%, Vegetation ${params.spectralMetrics.vegetationPct}%). Configure GEMINI_API_KEY for multimodal visual interpretation.`;
  }

  return insertSatelliteAnalysis({
    filename: params.filename,
    locationName: params.locationName,
    waterIndexPct: params.spectralMetrics.waterIndexPct,
    thermalAnomalyPct: params.spectralMetrics.thermalAnomalyPct,
    cloudDensityPct: params.spectralMetrics.cloudDensityPct,
    vegetationPct: params.spectralMetrics.vegetationPct,
    dominantHazard,
    aiSummary,
    dataStatus,
  });
}
