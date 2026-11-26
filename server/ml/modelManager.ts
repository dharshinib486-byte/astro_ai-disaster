import fs from 'fs';
import path from 'path';
import {
  CycloneTelemetry,
  DataStatus,
  FireSatelliteTelemetry,
  FloodRiverTelemetry,
  HazardType,
  MLModelSummary,
  ModelPredictionResult,
  MonitoredLocation,
  WeatherTelemetry,
} from '../../src/types/astro.js';
import {
  buildCycloneDataset,
  buildFireDataset,
  buildFloodDataset,
} from '../datasets/historicalDatasets.js';
import {
  predictWithArtifact,
  TrainedLogisticModelArtifact,
  trainMultinomialLogisticRegression,
} from './logisticClassifier.js';

const MODELS_DIR = path.resolve(process.cwd(), 'server', 'models');

interface LoadedModels {
  flood: TrainedLogisticModelArtifact;
  fire: TrainedLogisticModelArtifact;
  cyclone: TrainedLogisticModelArtifact;
}

let cachedModels: LoadedModels | null = null;

function ensureModelsDir(): void {
  if (!fs.existsSync(MODELS_DIR)) {
    fs.mkdirSync(MODELS_DIR, { recursive: true });
  }
}

function trainAndSaveAllModels(): LoadedModels {
  ensureModelsDir();

  const floodSpec = buildFloodDataset();
  const floodArtifact = trainMultinomialLogisticRegression({
    modelName: 'ASTRO Hydro-Flood Risk Classifier',
    modelVersion: '1.2.0',
    datasetName: floodSpec.datasetName,
    featureNames: floodSpec.featureNames,
    featureLabels: floodSpec.featureLabels,
    featureUnits: floodSpec.featureUnits,
    rows: floodSpec.rows,
    limitations: floodSpec.limitations,
    seed: 1007,
  });

  const fireSpec = buildFireDataset();
  const fireArtifact = trainMultinomialLogisticRegression({
    modelName: 'ASTRO Forest Fire Danger Classifier',
    modelVersion: '1.2.0',
    datasetName: fireSpec.datasetName,
    featureNames: fireSpec.featureNames,
    featureLabels: fireSpec.featureLabels,
    featureUnits: fireSpec.featureUnits,
    rows: fireSpec.rows,
    limitations: fireSpec.limitations,
    seed: 2029,
  });

  const cycloneSpec = buildCycloneDataset();
  const cycloneArtifact = trainMultinomialLogisticRegression({
    modelName: 'ASTRO Synoptic Cyclone Risk Classifier',
    modelVersion: '1.2.0',
    datasetName: cycloneSpec.datasetName,
    featureNames: cycloneSpec.featureNames,
    featureLabels: cycloneSpec.featureLabels,
    featureUnits: cycloneSpec.featureUnits,
    rows: cycloneSpec.rows,
    limitations: cycloneSpec.limitations,
    seed: 3041,
  });

  fs.writeFileSync(
    path.join(MODELS_DIR, 'flood_model.json'),
    JSON.stringify(floodArtifact, null, 2)
  );
  fs.writeFileSync(
    path.join(MODELS_DIR, 'fire_model.json'),
    JSON.stringify(fireArtifact, null, 2)
  );
  fs.writeFileSync(
    path.join(MODELS_DIR, 'cyclone_model.json'),
    JSON.stringify(cycloneArtifact, null, 2)
  );

  cachedModels = {
    flood: floodArtifact,
    fire: fireArtifact,
    cyclone: cycloneArtifact,
  };
  return cachedModels;
}

export function getLoadedModels(): LoadedModels {
  if (cachedModels) return cachedModels;
  ensureModelsDir();

  const floodPath = path.join(MODELS_DIR, 'flood_model.json');
  const firePath = path.join(MODELS_DIR, 'fire_model.json');
  const cyclonePath = path.join(MODELS_DIR, 'cyclone_model.json');

  if (
    fs.existsSync(floodPath) &&
    fs.existsSync(firePath) &&
    fs.existsSync(cyclonePath)
  ) {
    try {
      cachedModels = {
        flood: JSON.parse(fs.readFileSync(floodPath, 'utf-8')) as TrainedLogisticModelArtifact,
        fire: JSON.parse(fs.readFileSync(firePath, 'utf-8')) as TrainedLogisticModelArtifact,
        cyclone: JSON.parse(fs.readFileSync(cyclonePath, 'utf-8')) as TrainedLogisticModelArtifact,
      };
      return cachedModels;
    } catch {
      return trainAndSaveAllModels();
    }
  }

  return trainAndSaveAllModels();
}

export function retrainAllModels(): LoadedModels {
  return trainAndSaveAllModels();
}

export function getModelSummaries(): MLModelSummary[] {
  const models = getLoadedModels();
  const mapSummary = (
    hazardType: HazardType,
    art: TrainedLogisticModelArtifact
  ): MLModelSummary => ({
    hazardType,
    modelName: art.modelName,
    modelVersion: art.modelVersion,
    algorithm: art.algorithm,
    datasetName: art.datasetName,
    datasetSize: art.datasetSize,
    featureNames: art.featureNames,
    featureLabels: art.featureLabels,
    evaluation: art.evaluation,
    trainedAt: art.trainedAt,
    limitations: art.limitations,
  });

  return [
    mapSummary('Flood', models.flood),
    mapSummary('Forest Fire', models.fire),
    mapSummary('Cyclone', models.cyclone),
  ];
}

export function predictFloodRisk(
  location: MonitoredLocation,
  weather: WeatherTelemetry,
  river: FloodRiverTelemetry,
  dataStatusOverride?: DataStatus
): ModelPredictionResult {
  const model = getLoadedModels().flood;
  const missingFields: string[] = [];

  if (weather.rainfall24hMm === null) missingFields.push('24h rainfall');
  if (weather.rainfall72hMm === null) missingFields.push('72h rainfall');
  if (weather.humidityPct === null) missingFields.push('humidity');

  if (missingFields.length > 0) {
    return {
      hazardType: 'Flood',
      riskLevel: 'Low',
      probabilities: { Low: 0, Medium: 0, High: 0 },
      confidence: 0,
      modelName: model.modelName,
      modelVersion: model.modelVersion,
      dataStatus: 'API UNAVAILABLE',
      sufficientData: false,
      missingFields,
      explanation: `Insufficient meteorological telemetry (${missingFields.join(', ')} unavailable) to run reliable flood classification.`,
      topFactors: [],
      limitations: model.limitations,
      predictedAt: new Date().toISOString(),
    };
  }

  const dischargeRatio = river.dischargeRatio ?? 1.0;
  const soilMoisture = weather.soilMoisture ?? 0.25;
  const features = [
    weather.rainfall24hMm!,
    weather.rainfall72hMm!,
    dischargeRatio,
    soilMoisture,
    weather.humidityPct!,
    location.elevationM,
  ];

  const pred = predictWithArtifact(model, features);
  const status: DataStatus = dataStatusOverride ?? weather.status;

  return {
    hazardType: 'Flood',
    riskLevel: pred.riskLevel,
    probabilities: pred.probabilities,
    confidence: pred.confidence,
    modelName: model.modelName,
    modelVersion: model.modelVersion,
    dataStatus: status,
    sufficientData: true,
    missingFields: river.dischargeRatio === null ? ['GloFAS river discharge (defaulted to 1.0x baseline)'] : [],
    explanation: `Classified ${pred.riskLevel} flood risk for ${location.name} based on ${weather.rainfall24hMm!.toFixed(1)} mm 24h rainfall, ${weather.rainfall72hMm!.toFixed(1)} mm 72h accumulation, and ${dischargeRatio.toFixed(2)}x river discharge ratio.`,
    topFactors: pred.contributions.slice(0, 4),
    limitations: model.limitations,
    predictedAt: new Date().toISOString(),
  };
}

export function predictFireRisk(
  location: MonitoredLocation,
  weather: WeatherTelemetry,
  fire: FireSatelliteTelemetry,
  dataStatusOverride?: DataStatus
): ModelPredictionResult {
  const model = getLoadedModels().fire;
  const missingFields: string[] = [];

  if (weather.temperatureC === null) missingFields.push('temperature');
  if (weather.humidityPct === null) missingFields.push('relative humidity');
  if (weather.windSpeedKmh === null) missingFields.push('wind speed');

  if (missingFields.length > 0) {
    return {
      hazardType: 'Forest Fire',
      riskLevel: 'Low',
      probabilities: { Low: 0, Medium: 0, High: 0 },
      confidence: 0,
      modelName: model.modelName,
      modelVersion: model.modelVersion,
      dataStatus: 'API UNAVAILABLE',
      sufficientData: false,
      missingFields,
      explanation: `Insufficient fire-weather telemetry (${missingFields.join(', ')} unavailable) for AI fire danger classification.`,
      topFactors: [],
      limitations: model.limitations,
      predictedAt: new Date().toISOString(),
    };
  }

  const rain72 = weather.rainfall72hMm ?? 0;
  const drynessProxy = Number(Math.max(0, 15 - rain72 * 0.4).toFixed(1));
  const soilMoisture = weather.soilMoisture ?? 0.2;

  const features = [
    weather.temperatureC!,
    weather.humidityPct!,
    weather.windSpeedKmh!,
    drynessProxy,
    soilMoisture,
    fire.nearbyHotspotsCount,
  ];

  const pred = predictWithArtifact(model, features);
  const status: DataStatus = dataStatusOverride ?? weather.status;

  return {
    hazardType: 'Forest Fire',
    riskLevel: pred.riskLevel,
    probabilities: pred.probabilities,
    confidence: pred.confidence,
    modelName: model.modelName,
    modelVersion: model.modelVersion,
    dataStatus: status,
    sufficientData: true,
    missingFields: [],
    explanation: `AI-predicted fire danger is ${pred.riskLevel} for ${location.name} (${weather.temperatureC!.toFixed(1)}°C, ${weather.humidityPct!.toFixed(0)}% RH, ${weather.windSpeedKmh!.toFixed(1)} km/h wind, ${fire.nearbyHotspotsCount} satellite fire events within 250 km).`,
    topFactors: pred.contributions.slice(0, 4),
    limitations: model.limitations,
    predictedAt: new Date().toISOString(),
  };
}

export function predictCycloneRisk(
  location: MonitoredLocation,
  weather: WeatherTelemetry,
  cyclone: CycloneTelemetry,
  dataStatusOverride?: DataStatus
): ModelPredictionResult {
  const model = getLoadedModels().cyclone;
  const missingFields: string[] = [];

  if (weather.pressureHpa === null) missingFields.push('surface pressure');
  if (weather.windSpeedKmh === null) missingFields.push('sustained wind speed');

  if (missingFields.length > 0) {
    return {
      hazardType: 'Cyclone',
      riskLevel: 'Low',
      probabilities: { Low: 0, Medium: 0, High: 0 },
      confidence: 0,
      modelName: model.modelName,
      modelVersion: model.modelVersion,
      dataStatus: 'API UNAVAILABLE',
      sufficientData: false,
      missingFields,
      explanation: `Insufficient synoptic atmospheric telemetry (${missingFields.join(', ')} unavailable) to classify cyclone stress.`,
      topFactors: [],
      limitations: model.limitations,
      predictedAt: new Date().toISOString(),
    };
  }

  const pressureDrop = Math.max(0, 1013 - weather.pressureHpa!);
  const windGusts = weather.windGustsKmh ?? weather.windSpeedKmh! * 1.3;
  const closestDistKm =
    cyclone.nearbyStormEvents.length > 0
      ? Math.min(...cyclone.nearbyStormEvents.map((e) => e.distanceKm ?? 999))
      : 1000;
  const proximityScore = Number(Math.max(0, Math.min(1, 1 - closestDistKm / 800)).toFixed(2));

  const features = [
    weather.pressureHpa!,
    Number(pressureDrop.toFixed(1)),
    weather.windSpeedKmh!,
    Number(windGusts.toFixed(1)),
    proximityScore,
    location.coastal ? 1 : 0,
  ];

  const pred = predictWithArtifact(model, features);
  const status: DataStatus = dataStatusOverride ?? weather.status;

  return {
    hazardType: 'Cyclone',
    riskLevel: pred.riskLevel,
    probabilities: pred.probabilities,
    confidence: pred.confidence,
    modelName: model.modelName,
    modelVersion: model.modelVersion,
    dataStatus: status,
    sufficientData: true,
    missingFields: [],
    explanation: `Synoptic cyclone stress classified as ${pred.riskLevel} for ${location.name} (${weather.pressureHpa!.toFixed(1)} hPa surface pressure, ${weather.windSpeedKmh!.toFixed(1)} km/h wind, ${cyclone.nearbyStormEvents.length} NASA EONET storm systems within 800 km).`,
    topFactors: pred.contributions.slice(0, 4),
    limitations: model.limitations,
    predictedAt: new Date().toISOString(),
  };
}
