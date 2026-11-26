export type RiskLevel = 'Low' | 'Medium' | 'High';

export type DataStatus =
  | 'LIVE'
  | 'NEAR-REAL-TIME'
  | 'HISTORICAL'
  | 'DEMO DATA'
  | 'API UNAVAILABLE';

export type HazardType = 'Flood' | 'Forest Fire' | 'Cyclone';

export interface MonitoredLocation {
  id: string;
  name: string;
  region: string;
  country: string;
  lat: number;
  lon: number;
  elevationM: number;
  coastal: boolean;
  notes?: string;
}

export interface HourlyForecastPoint {
  time: string;
  rainMm: number;
  precipitationProbPct: number;
  windSpeedKmh: number;
  pressureHpa: number;
  temperatureC: number;
}

export interface WeatherTelemetry {
  source: string;
  status: DataStatus;
  observedAt: string;
  temperatureC: number | null;
  humidityPct: number | null;
  windSpeedKmh: number | null;
  windGustsKmh: number | null;
  pressureHpa: number | null;
  rainfall1hMm: number | null;
  rainfall24hMm: number | null;
  rainfall72hMm: number | null;
  precipitationProbPct: number | null;
  soilMoisture: number | null;
  hourlyForecast: HourlyForecastPoint[];
  error?: string;
}

export interface FloodRiverTelemetry {
  source: string;
  status: DataStatus;
  observedAt: string;
  riverDischargeM3s: number | null;
  riverDischargeMeanM3s: number | null;
  riverDischargeMaxM3s: number | null;
  dischargeRatio: number | null;
  error?: string;
}

export interface NasaEonetEvent {
  id: string;
  title: string;
  category: string;
  categoryId: string;
  lat: number;
  lon: number;
  date: string;
  link: string;
  distanceKm?: number;
  source: string;
}

export interface FireSatelliteTelemetry {
  source: string;
  status: DataStatus;
  firmsConfigured: boolean;
  firmsStatus: DataStatus;
  firmsMessage: string;
  observedAt: string;
  nearbyHotspotsCount: number;
  globalFireEventsCount: number;
  hotspots: Array<{
    id: string;
    title: string;
    lat: number;
    lon: number;
    date: string;
    distanceKm: number;
    source: string;
    brightnessK?: number;
    confidence?: string;
  }>;
  error?: string;
}

export interface CycloneTelemetry {
  source: string;
  status: DataStatus;
  observedAt: string;
  activeStormEventsCount: number;
  nearbyStormEvents: NasaEonetEvent[];
  globalStormEvents: NasaEonetEvent[];
  pressureDropHpa: number | null;
  error?: string;
}

export interface ClassProbabilities {
  Low: number;
  Medium: number;
  High: number;
}

export interface FeatureContribution {
  feature: string;
  label: string;
  value: number;
  unit: string;
  impactScore: number;
}

export interface ModelPredictionResult {
  hazardType: HazardType;
  riskLevel: RiskLevel;
  probabilities: ClassProbabilities;
  confidence: number;
  modelName: string;
  modelVersion: string;
  dataStatus: DataStatus;
  sufficientData: boolean;
  missingFields: string[];
  explanation: string;
  topFactors: FeatureContribution[];
  limitations: string[];
  predictedAt: string;
}

export interface MLModelEvaluation {
  accuracy: number;
  macroF1: number;
  trainSamples: number;
  validationSamples: number;
  classes: RiskLevel[];
  confusionMatrix: number[][];
  perClassMetrics: Record<
    RiskLevel,
    { precision: number; recall: number; f1: number; support: number }
  >;
}

export interface MLModelSummary {
  hazardType: HazardType;
  modelName: string;
  modelVersion: string;
  algorithm: string;
  datasetName: string;
  datasetSize: number;
  featureNames: string[];
  featureLabels: Record<string, string>;
  evaluation: MLModelEvaluation;
  trainedAt: string;
  limitations: string[];
}

export interface AlertRecord {
  id: number;
  disasterType: HazardType;
  locationName: string;
  lat: number;
  lon: number;
  riskLevel: RiskLevel;
  dataSource: string;
  dataStatus: DataStatus;
  explanation: string;
  officialReference: string;
  acknowledged: boolean;
  observedAt: string;
  createdAt: string;
}

export interface VerifiedHospital {
  id: string;
  name: string;
  facilityType: string;
  lat: number;
  lon: number;
  distanceKm: number;
  address: string;
  emergencyFlag: string;
  source: string;
}

export interface HospitalSearchResult {
  status: DataStatus;
  source: string;
  retrievedAt: string;
  hospitals: VerifiedHospital[];
  error?: string;
}

export interface SatelliteAnalysisRecord {
  id: number;
  filename: string;
  locationName: string;
  waterIndexPct: number;
  thermalAnomalyPct: number;
  cloudDensityPct: number;
  vegetationPct: number;
  dominantHazard: string;
  aiSummary: string;
  dataStatus: DataStatus;
  createdAt: string;
}

export interface ReportRecord {
  id: number;
  reportCode: string;
  title: string;
  disasterCategory: string;
  locationName: string;
  riskLevel: RiskLevel;
  dataStatus: DataStatus;
  summary: Record<string, unknown>;
  createdAt: string;
}

export interface ObservationHistoryRecord {
  id: number;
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
  createdAt: string;
}

export interface PredictionHistoryRecord {
  id: number;
  locationName: string;
  hazardType: HazardType;
  riskLevel: RiskLevel;
  confidence: number;
  probabilities: ClassProbabilities;
  modelVersion: string;
  dataStatus: DataStatus;
  explanation: string;
  createdAt: string;
}

export interface IntegratedTelemetrySnapshot {
  location: MonitoredLocation;
  appMode: 'LIVE DATA MODE' | 'HISTORICAL DATA MODE' | 'DEMO MODE';
  lastSyncAt: string;
  weather: WeatherTelemetry;
  riverFlood: FloodRiverTelemetry;
  fire: FireSatelliteTelemetry;
  cyclone: CycloneTelemetry;
  predictions: {
    flood: ModelPredictionResult;
    fire: ModelPredictionResult;
    cyclone: ModelPredictionResult;
  };
  overallRisk: RiskLevel;
  systemStatus: {
    weatherApi: DataStatus;
    floodApi: DataStatus;
    nasaEonetApi: DataStatus;
    nasaFirmsApi: DataStatus;
    database: 'CONNECTED' | 'ERROR';
    mlModelsLoaded: number;
    geminiAgentConfigured: boolean;
  };
}
