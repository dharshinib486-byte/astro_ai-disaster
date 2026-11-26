import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { OFFICIAL_EMERGENCY_CONTACTS, SATELLITE_DATA_SOURCES } from './server/config.js';
import {
  acknowledgeAlert,
  appendChatMessage,
  getDb,
  insertReport,
  listAlerts,
  listChatHistory,
  listLocations,
  listObservations,
  listPredictions,
  listReports,
  listSatelliteAnalyses,
  saveLocation,
} from './server/database.js';
import { getLoadedModels, getModelSummaries, retrainAllModels } from './server/ml/modelManager.js';
import {
  analyzeSatelliteImage,
  chatWithDisasterAssistant,
  runDemoSimulation,
  runIntegratedAssessment,
} from './server/services/aiAgent.js';
import {
  fetchVerifiedHospitals,
  searchLocationsByName,
} from './server/services/dataCollection.js';
import { IntegratedTelemetrySnapshot, MonitoredLocation, RiskLevel } from './src/types/astro.js';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  // Initialize SQLite database & pre-load trained ML models on startup
  getDb();
  getLoadedModels();

  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      database: 'connected',
      modelsLoaded: getModelSummaries().length,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/sources', (_req, res) => {
    res.json({
      satelliteSources: SATELLITE_DATA_SOURCES,
      officialEmergencyContacts: OFFICIAL_EMERGENCY_CONTACTS,
      firmsConfigured: Boolean(process.env.FIRMS_MAP_KEY?.trim()),
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY?.trim() &&
          process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
    });
  });

  app.get('/api/locations', (_req, res) => {
    res.json({ locations: listLocations() });
  });

  app.get('/api/locations/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    if (q.trim().length < 2) {
      res.json({ results: [] });
      return;
    }
    try {
      const results = await searchLocationsByName(q);
      res.json({ results });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Geocoding API unavailable',
        results: [],
      });
    }
  });

  app.post('/api/locations', (req, res) => {
    const body = req.body as Partial<MonitoredLocation>;
    if (
      !body.id ||
      !body.name ||
      typeof body.lat !== 'number' ||
      typeof body.lon !== 'number'
    ) {
      res.status(400).json({ error: 'Invalid location payload' });
      return;
    }
    const saved = saveLocation({
      id: String(body.id),
      name: String(body.name),
      region: String(body.region ?? 'Global'),
      country: String(body.country ?? 'Unknown'),
      lat: body.lat,
      lon: body.lon,
      elevationM: typeof body.elevationM === 'number' ? body.elevationM : 20,
      coastal: Boolean(body.coastal),
      notes: typeof body.notes === 'string' ? body.notes : '',
    });
    res.json({ location: saved });
  });

  app.post('/api/telemetry/sync', async (req, res) => {
    const body = req.body as { locationId?: string; location?: MonitoredLocation };
    const locations = listLocations();
    const target =
      body.location ??
      locations.find((l) => l.id === body.locationId) ??
      locations[0];

    if (!target) {
      res.status(404).json({ error: 'No monitored location found' });
      return;
    }

    try {
      const snapshot = await runIntegratedAssessment(target);
      res.json(snapshot);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to run telemetry sync',
      });
    }
  });

  app.post('/api/demo/simulate', (req, res) => {
    const body = req.body as {
      locationId?: string;
      scenario?: 'flood' | 'fire' | 'cyclone';
    };
    const locations = listLocations();
    const target = locations.find((l) => l.id === body.locationId) ?? locations[0];
    const scenario =
      body.scenario === 'fire' || body.scenario === 'cyclone'
        ? body.scenario
        : 'flood';

    const snapshot = runDemoSimulation(target, scenario);
    res.json(snapshot);
  });

  app.get('/api/ml/models', (_req, res) => {
    res.json({ models: getModelSummaries() });
  });

  app.post('/api/ml/retrain', (_req, res) => {
    retrainAllModels();
    res.json({ models: getModelSummaries(), retrainedAt: new Date().toISOString() });
  });

  app.get('/api/alerts', (_req, res) => {
    res.json({ alerts: listAlerts(60) });
  });

  app.post('/api/alerts/:id/acknowledge', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid alert ID' });
      return;
    }
    const updated = acknowledgeAlert(id);
    res.json({ acknowledged: updated });
  });

  app.get('/api/hospitals', async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const radius = Number(req.query.radius) || 15000;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      res.status(400).json({ error: 'Valid lat and lon parameters required' });
      return;
    }
    const result = await fetchVerifiedHospitals(lat, lon, radius);
    res.json(result);
  });

  app.post('/api/satellite/analyze', async (req, res) => {
    const body = req.body as {
      filename?: string;
      locationName?: string;
      imageBase64?: string;
      mimeType?: string;
      spectralMetrics?: {
        waterIndexPct: number;
        thermalAnomalyPct: number;
        cloudDensityPct: number;
        vegetationPct: number;
      };
    };

    if (!body.imageBase64 || !body.spectralMetrics) {
      res.status(400).json({ error: 'imageBase64 and spectralMetrics are required' });
      return;
    }

    try {
      const record = await analyzeSatelliteImage({
        filename: body.filename ?? 'satellite_frame.jpg',
        locationName: body.locationName ?? 'Selected Sector',
        imageBase64: body.imageBase64,
        mimeType: body.mimeType ?? 'image/jpeg',
        spectralMetrics: body.spectralMetrics,
      });
      res.json({ analysis: record });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Satellite analysis failed',
      });
    }
  });

  app.get('/api/satellite/history', (_req, res) => {
    res.json({ analyses: listSatelliteAnalyses(30) });
  });

  app.get('/api/reports', (_req, res) => {
    res.json({ reports: listReports(40) });
  });

  app.post('/api/reports', (req, res) => {
    const body = req.body as {
      title?: string;
      disasterCategory?: string;
      locationName?: string;
      riskLevel?: RiskLevel;
      dataStatus?: IntegratedTelemetrySnapshot['weather']['status'];
      summary?: Record<string, unknown>;
    };

    if (!body.title || !body.locationName || !body.disasterCategory) {
      res.status(400).json({ error: 'title, disasterCategory, and locationName required' });
      return;
    }

    const reportCode = `ASTRO-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(
      1000 + Math.random() * 9000
    )}`;

    const created = insertReport({
      reportCode,
      title: body.title,
      disasterCategory: body.disasterCategory,
      locationName: body.locationName,
      riskLevel: body.riskLevel ?? 'Low',
      dataStatus: body.dataStatus ?? 'LIVE',
      summary: body.summary ?? {},
    });

    res.json({ report: created });
  });

  app.get('/api/history', (_req, res) => {
    res.json({
      observations: listObservations(50),
      predictions: listPredictions(60),
      analyses: listSatelliteAnalyses(30),
      reports: listReports(40),
    });
  });

  app.get('/api/chat', (_req, res) => {
    res.json({ messages: listChatHistory(40) });
  });

  app.post('/api/chat', async (req, res) => {
    const body = req.body as {
      question?: string;
      locationId?: string;
      latestSnapshot?: IntegratedTelemetrySnapshot | null;
    };

    if (!body.question || !body.question.trim()) {
      res.status(400).json({ error: 'Question is required' });
      return;
    }

    const locations = listLocations();
    const target =
      body.latestSnapshot?.location ??
      locations.find((l) => l.id === body.locationId) ??
      locations[0];

    try {
      appendChatMessage('user', body.question.trim(), target.name);
      const reply = await chatWithDisasterAssistant({
        question: body.question.trim(),
        location: target,
        latestSnapshot: body.latestSnapshot,
      });
      appendChatMessage('assistant', reply.answer, target.name);
      res.json({
        answer: reply.answer,
        groundedSources: reply.groundedSources,
        messages: listChatHistory(40),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Assistant request failed',
      });
    }
  });

  // Vite middleware in development, static dist in production
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve('dist'));
  if (isProd) {
    app.use(express.static(path.resolve('dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve('dist', 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ASTRO Command Center server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('ASTRO server startup failed:', err);
  process.exit(1);
});
