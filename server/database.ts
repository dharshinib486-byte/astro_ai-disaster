import Database from 'better-sqlite3';
import path from 'path';
import {
  AlertRecord,
  DataStatus,
  HazardType,
  MonitoredLocation,
  ObservationHistoryRecord,
  PredictionHistoryRecord,
  ReportRecord,
  RiskLevel,
  SatelliteAnalysisRecord,
} from '../src/types/astro.js';
import { DEFAULT_MONITORED_LOCATIONS } from './config.js';

const DB_PATH = path.resolve(process.cwd(), 'astro.db');

let db: Database.Database;

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    initializeSchema(db);
  }
  return db;
}

function initializeSchema(database: Database.Database): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS locations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      region TEXT NOT NULL,
      country TEXT NOT NULL,
      lat REAL NOT NULL,
      lon REAL NOT NULL,
      elevation_m REAL NOT NULL DEFAULT 0,
      coastal INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS observations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      location_name TEXT NOT NULL,
      lat REAL NOT NULL,
      lon REAL NOT NULL,
      source TEXT NOT NULL,
      data_status TEXT NOT NULL,
      rainfall_24h_mm REAL,
      river_discharge_m3s REAL,
      temperature_c REAL,
      humidity_pct REAL,
      wind_speed_kmh REAL,
      pressure_hpa REAL,
      fire_hotspots_count INTEGER NOT NULL DEFAULT 0,
      cyclone_events_count INTEGER NOT NULL DEFAULT 0,
      observed_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS predictions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      location_name TEXT NOT NULL,
      hazard_type TEXT NOT NULL,
      risk_level TEXT NOT NULL,
      confidence REAL NOT NULL,
      prob_low REAL NOT NULL,
      prob_medium REAL NOT NULL,
      prob_high REAL NOT NULL,
      model_version TEXT NOT NULL,
      data_status TEXT NOT NULL,
      explanation TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      disaster_type TEXT NOT NULL,
      location_name TEXT NOT NULL,
      lat REAL NOT NULL,
      lon REAL NOT NULL,
      risk_level TEXT NOT NULL,
      data_source TEXT NOT NULL,
      data_status TEXT NOT NULL,
      explanation TEXT NOT NULL,
      official_reference TEXT NOT NULL,
      acknowledged INTEGER NOT NULL DEFAULT 0,
      observed_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS satellite_analyses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL,
      location_name TEXT NOT NULL,
      water_index_pct REAL NOT NULL,
      thermal_anomaly_pct REAL NOT NULL,
      cloud_density_pct REAL NOT NULL,
      vegetation_pct REAL NOT NULL,
      dominant_hazard TEXT NOT NULL,
      ai_summary TEXT NOT NULL,
      data_status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      report_code TEXT NOT NULL,
      title TEXT NOT NULL,
      disaster_category TEXT NOT NULL,
      location_name TEXT NOT NULL,
      risk_level TEXT NOT NULL,
      data_status TEXT NOT NULL,
      summary_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      context_location TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const upsertLocation = database.prepare(`
    INSERT OR IGNORE INTO locations (id, name, region, country, lat, lon, elevation_m, coastal, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const now = new Date().toISOString();
  const insertDefaults = database.transaction((locs: MonitoredLocation[]) => {
    for (const loc of locs) {
      upsertLocation.run(
        loc.id,
        loc.name,
        loc.region,
        loc.country,
        loc.lat,
        loc.lon,
        loc.elevationM,
        loc.coastal ? 1 : 0,
        loc.notes ?? '',
        now
      );
    }
  });
  insertDefaults(DEFAULT_MONITORED_LOCATIONS);
}

export function listLocations(): MonitoredLocation[] {
  const rows = getDb()
    .prepare(
      `SELECT id, name, region, country, lat, lon, elevation_m, coastal, notes
       FROM locations
       ORDER BY name ASC`
    )
    .all() as Array<{
    id: string;
    name: string;
    region: string;
    country: string;
    lat: number;
    lon: number;
    elevation_m: number;
    coastal: number;
    notes: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    region: r.region,
    country: r.country,
    lat: r.lat,
    lon: r.lon,
    elevationM: r.elevation_m,
    coastal: r.coastal === 1,
    notes: r.notes,
  }));
}

export function saveLocation(loc: MonitoredLocation): MonitoredLocation {
  const stmt = getDb().prepare(`
    INSERT INTO locations (id, name, region, country, lat, lon, elevation_m, coastal, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      region = excluded.region,
      country = excluded.country,
      lat = excluded.lat,
      lon = excluded.lon,
      elevation_m = excluded.elevation_m,
      coastal = excluded.coastal,
      notes = excluded.notes
  `);
  stmt.run(
    loc.id,
    loc.name,
    loc.region,
    loc.country,
    loc.lat,
    loc.lon,
    loc.elevationM,
    loc.coastal ? 1 : 0,
    loc.notes ?? '',
    new Date().toISOString()
  );
  return loc;
}

export function insertObservation(record: {
  locationName: string;
  lat: number;
  lon: number;
  source: string;
  dataStatus: DataStatus;
  rainfall24hMm: number | null;
  riverDischargeM3s: number | null;
  temperatureC: number | null;
  humidityPct: number | null;
  windSpeedKmh: number | null;
  pressureHpa: number | null;
  fireHotspotsCount: number;
  cycloneEventsCount: number;
  observedAt: string;
}): number {
  const stmt = getDb().prepare(`
    INSERT INTO observations (
      location_name, lat, lon, source, data_status,
      rainfall_24h_mm, river_discharge_m3s, temperature_c, humidity_pct,
      wind_speed_kmh, pressure_hpa, fire_hotspots_count, cyclone_events_count,
      observed_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(
    record.locationName,
    record.lat,
    record.lon,
    record.source,
    record.dataStatus,
    record.rainfall24hMm,
    record.riverDischargeM3s,
    record.temperatureC,
    record.humidityPct,
    record.windSpeedKmh,
    record.pressureHpa,
    record.fireHotspotsCount,
    record.cycloneEventsCount,
    record.observedAt,
    new Date().toISOString()
  );
  return Number(info.lastInsertRowid);
}

export function listObservations(limit = 50): ObservationHistoryRecord[] {
  const rows = getDb()
    .prepare(
      `SELECT id, location_name, lat, lon, source, data_status,
              rainfall_24h_mm, river_discharge_m3s, temperature_c, humidity_pct,
              wind_speed_kmh, pressure_hpa, fire_hotspots_count, cyclone_events_count,
              observed_at, created_at
       FROM observations
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(limit) as Array<{
    id: number;
    location_name: string;
    lat: number;
    lon: number;
    source: string;
    data_status: DataStatus;
    rainfall_24h_mm: number | null;
    river_discharge_m3s: number | null;
    temperature_c: number | null;
    humidity_pct: number | null;
    wind_speed_kmh: number | null;
    pressure_hpa: number | null;
    fire_hotspots_count: number;
    cyclone_events_count: number;
    observed_at: string;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    locationName: r.location_name,
    lat: r.lat,
    lon: r.lon,
    source: r.source,
    dataStatus: r.data_status,
    rainfall24hMm: r.rainfall_24h_mm,
    riverDischargeM3s: r.river_discharge_m3s,
    temperatureC: r.temperature_c,
    humidityPct: r.humidity_pct,
    windSpeedKmh: r.wind_speed_kmh,
    pressureHpa: r.pressure_hpa,
    fireHotspotsCount: r.fire_hotspots_count,
    cycloneEventsCount: r.cyclone_events_count,
    observedAt: r.observed_at,
    createdAt: r.created_at,
  }));
}

export function insertPrediction(record: {
  locationName: string;
  hazardType: HazardType;
  riskLevel: RiskLevel;
  confidence: number;
  probLow: number;
  probMedium: number;
  probHigh: number;
  modelVersion: string;
  dataStatus: DataStatus;
  explanation: string;
}): number {
  const stmt = getDb().prepare(`
    INSERT INTO predictions (
      location_name, hazard_type, risk_level, confidence,
      prob_low, prob_medium, prob_high, model_version, data_status, explanation, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const info = stmt.run(
    record.locationName,
    record.hazardType,
    record.riskLevel,
    record.confidence,
    record.probLow,
    record.probMedium,
    record.probHigh,
    record.modelVersion,
    record.dataStatus,
    record.explanation,
    new Date().toISOString()
  );
  return Number(info.lastInsertRowid);
}

export function listPredictions(limit = 60): PredictionHistoryRecord[] {
  const rows = getDb()
    .prepare(
      `SELECT id, location_name, hazard_type, risk_level, confidence,
              prob_low, prob_medium, prob_high, model_version, data_status, explanation, created_at
       FROM predictions
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(limit) as Array<{
    id: number;
    location_name: string;
    hazard_type: HazardType;
    risk_level: RiskLevel;
    confidence: number;
    prob_low: number;
    prob_medium: number;
    prob_high: number;
    model_version: string;
    data_status: DataStatus;
    explanation: string;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    locationName: r.location_name,
    hazardType: r.hazard_type,
    riskLevel: r.risk_level,
    confidence: r.confidence,
    probabilities: {
      Low: r.prob_low,
      Medium: r.prob_medium,
      High: r.prob_high,
    },
    modelVersion: r.model_version,
    dataStatus: r.data_status,
    explanation: r.explanation,
    createdAt: r.created_at,
  }));
}

export function insertAlertIfNew(record: {
  disasterType: HazardType;
  locationName: string;
  lat: number;
  lon: number;
  riskLevel: RiskLevel;
  dataSource: string;
  dataStatus: DataStatus;
  explanation: string;
  officialReference: string;
  observedAt: string;
}): number | null {
  const existing = getDb()
    .prepare(
      `SELECT id, created_at FROM alerts
       WHERE disaster_type = ? AND location_name = ? AND risk_level = ? AND acknowledged = 0
       ORDER BY id DESC LIMIT 1`
    )
    .get(record.disasterType, record.locationName, record.riskLevel) as
    | { id: number; created_at: string }
    | undefined;

  if (existing) {
    const ageMs = Date.now() - new Date(existing.created_at).getTime();
    if (ageMs < 30 * 60 * 1000) {
      return existing.id;
    }
  }

  const stmt = getDb().prepare(`
    INSERT INTO alerts (
      disaster_type, location_name, lat, lon, risk_level,
      data_source, data_status, explanation, official_reference,
      acknowledged, observed_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `);
  const info = stmt.run(
    record.disasterType,
    record.locationName,
    record.lat,
    record.lon,
    record.riskLevel,
    record.dataSource,
    record.dataStatus,
    record.explanation,
    record.officialReference,
    record.observedAt,
    new Date().toISOString()
  );
  return Number(info.lastInsertRowid);
}

export function listAlerts(limit = 50): AlertRecord[] {
  const rows = getDb()
    .prepare(
      `SELECT id, disaster_type, location_name, lat, lon, risk_level,
              data_source, data_status, explanation, official_reference,
              acknowledged, observed_at, created_at
       FROM alerts
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(limit) as Array<{
    id: number;
    disaster_type: HazardType;
    location_name: string;
    lat: number;
    lon: number;
    risk_level: RiskLevel;
    data_source: string;
    data_status: DataStatus;
    explanation: string;
    official_reference: string;
    acknowledged: number;
    observed_at: string;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    disasterType: r.disaster_type,
    locationName: r.location_name,
    lat: r.lat,
    lon: r.lon,
    riskLevel: r.risk_level,
    dataSource: r.data_source,
    dataStatus: r.data_status,
    explanation: r.explanation,
    officialReference: r.official_reference,
    acknowledged: r.acknowledged === 1,
    observedAt: r.observed_at,
    createdAt: r.created_at,
  }));
}

export function acknowledgeAlert(id: number): boolean {
  const res = getDb().prepare(`UPDATE alerts SET acknowledged = 1 WHERE id = ?`).run(id);
  return res.changes > 0;
}

export function insertSatelliteAnalysis(record: {
  filename: string;
  locationName: string;
  waterIndexPct: number;
  thermalAnomalyPct: number;
  cloudDensityPct: number;
  vegetationPct: number;
  dominantHazard: string;
  aiSummary: string;
  dataStatus: DataStatus;
}): SatelliteAnalysisRecord {
  const createdAt = new Date().toISOString();
  const info = getDb()
    .prepare(
      `INSERT INTO satellite_analyses (
        filename, location_name, water_index_pct, thermal_anomaly_pct,
        cloud_density_pct, vegetation_pct, dominant_hazard, ai_summary,
        data_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      record.filename,
      record.locationName,
      record.waterIndexPct,
      record.thermalAnomalyPct,
      record.cloudDensityPct,
      record.vegetationPct,
      record.dominantHazard,
      record.aiSummary,
      record.dataStatus,
      createdAt
    );

  return {
    id: Number(info.lastInsertRowid),
    ...record,
    createdAt,
  };
}

export function listSatelliteAnalyses(limit = 30): SatelliteAnalysisRecord[] {
  const rows = getDb()
    .prepare(
      `SELECT id, filename, location_name, water_index_pct, thermal_anomaly_pct,
              cloud_density_pct, vegetation_pct, dominant_hazard, ai_summary,
              data_status, created_at
       FROM satellite_analyses
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(limit) as Array<{
    id: number;
    filename: string;
    location_name: string;
    water_index_pct: number;
    thermal_anomaly_pct: number;
    cloud_density_pct: number;
    vegetation_pct: number;
    dominant_hazard: string;
    ai_summary: string;
    data_status: DataStatus;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    filename: r.filename,
    locationName: r.location_name,
    waterIndexPct: r.water_index_pct,
    thermalAnomalyPct: r.thermal_anomaly_pct,
    cloudDensityPct: r.cloud_density_pct,
    vegetationPct: r.vegetation_pct,
    dominantHazard: r.dominant_hazard,
    aiSummary: r.ai_summary,
    dataStatus: r.data_status,
    createdAt: r.created_at,
  }));
}

export function insertReport(record: {
  reportCode: string;
  title: string;
  disasterCategory: string;
  locationName: string;
  riskLevel: RiskLevel;
  dataStatus: DataStatus;
  summary: Record<string, unknown>;
}): ReportRecord {
  const createdAt = new Date().toISOString();
  const info = getDb()
    .prepare(
      `INSERT INTO reports (
        report_code, title, disaster_category, location_name,
        risk_level, data_status, summary_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      record.reportCode,
      record.title,
      record.disasterCategory,
      record.locationName,
      record.riskLevel,
      record.dataStatus,
      JSON.stringify(record.summary),
      createdAt
    );

  return {
    id: Number(info.lastInsertRowid),
    ...record,
    createdAt,
  };
}

export function listReports(limit = 40): ReportRecord[] {
  const rows = getDb()
    .prepare(
      `SELECT id, report_code, title, disaster_category, location_name,
              risk_level, data_status, summary_json, created_at
       FROM reports
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(limit) as Array<{
    id: number;
    report_code: string;
    title: string;
    disaster_category: string;
    location_name: string;
    risk_level: RiskLevel;
    data_status: DataStatus;
    summary_json: string;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    reportCode: r.report_code,
    title: r.title,
    disasterCategory: r.disaster_category,
    locationName: r.location_name,
    riskLevel: r.risk_level,
    dataStatus: r.data_status,
    summary: JSON.parse(r.summary_json) as Record<string, unknown>,
    createdAt: r.created_at,
  }));
}

export function appendChatMessage(role: 'user' | 'assistant', content: string, contextLocation: string): void {
  getDb()
    .prepare(
      `INSERT INTO chat_history (role, content, context_location, created_at)
       VALUES (?, ?, ?, ?)`
    )
    .run(role, content, contextLocation, new Date().toISOString());
}

export function listChatHistory(limit = 30): Array<{
  id: number;
  role: 'user' | 'assistant';
  content: string;
  contextLocation: string;
  createdAt: string;
}> {
  const rows = getDb()
    .prepare(
      `SELECT id, role, content, context_location, created_at
       FROM chat_history
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(limit) as Array<{
    id: number;
    role: 'user' | 'assistant';
    content: string;
    context_location: string;
    created_at: string;
  }>;

  return rows
    .reverse()
    .map((r) => ({
      id: r.id,
      role: r.role,
      content: r.content,
      contextLocation: r.context_location,
      createdAt: r.created_at,
    }));
}
