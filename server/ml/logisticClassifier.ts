import {
  ClassProbabilities,
  MLModelEvaluation,
  RiskLevel,
} from '../../src/types/astro.js';
import { DatasetRow } from '../datasets/historicalDatasets.js';

export const RISK_CLASSES: RiskLevel[] = ['Low', 'Medium', 'High'];

export interface TrainedLogisticModelArtifact {
  modelName: string;
  modelVersion: string;
  algorithm: string;
  datasetName: string;
  datasetSize: number;
  featureNames: string[];
  featureLabels: Record<string, string>;
  featureUnits: Record<string, string>;
  means: number[];
  stds: number[];
  weights: number[][]; // [numClasses][numFeatures]
  biases: number[]; // [numClasses]
  evaluation: MLModelEvaluation;
  limitations: string[];
  trainedAt: string;
}

function softmax(logits: number[]): number[] {
  const maxLogit = Math.max(...logits);
  const exps = logits.map((v) => Math.exp(v - maxLogit));
  const sum = exps.reduce((acc, v) => acc + v, 0);
  return exps.map((v) => v / sum);
}

function seededShuffle<T>(arr: T[], seed: number): T[] {
  const copy = [...arr];
  let state = seed >>> 0;
  for (let i = copy.length - 1; i > 0; i--) {
    state = (1664525 * state + 1013904223) >>> 0;
    const j = state % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function trainMultinomialLogisticRegression(params: {
  modelName: string;
  modelVersion: string;
  datasetName: string;
  featureNames: string[];
  featureLabels: Record<string, string>;
  featureUnits: Record<string, string>;
  rows: DatasetRow[];
  limitations: string[];
  seed?: number;
}): TrainedLogisticModelArtifact {
  const numClasses = RISK_CLASSES.length;
  const numFeatures = params.featureNames.length;
  const shuffled = seededShuffle(params.rows, params.seed ?? 101);

  const splitIdx = Math.floor(shuffled.length * 0.8);
  const trainRows = shuffled.slice(0, splitIdx);
  const valRows = shuffled.slice(splitIdx);

  // Compute standardization statistics strictly on training split
  const means = new Array<number>(numFeatures).fill(0);
  const stds = new Array<number>(numFeatures).fill(0);

  for (const row of trainRows) {
    for (let j = 0; j < numFeatures; j++) {
      means[j] += row.features[j];
    }
  }
  for (let j = 0; j < numFeatures; j++) {
    means[j] /= trainRows.length;
  }

  for (const row of trainRows) {
    for (let j = 0; j < numFeatures; j++) {
      const diff = row.features[j] - means[j];
      stds[j] += diff * diff;
    }
  }
  for (let j = 0; j < numFeatures; j++) {
    stds[j] = Math.sqrt(stds[j] / trainRows.length) || 1;
  }

  const normalize = (feats: number[]): number[] =>
    feats.map((v, j) => (v - means[j]) / stds[j]);

  const XTrain = trainRows.map((r) => normalize(r.features));
  const yTrain = trainRows.map((r) => RISK_CLASSES.indexOf(r.label));

  // Initialize weights & biases
  const weights: number[][] = Array.from({ length: numClasses }, () =>
    new Array<number>(numFeatures).fill(0)
  );
  const biases: number[] = new Array<number>(numClasses).fill(0);

  const epochs = 450;
  const learningRate = 0.14;
  const l2Lambda = 0.008;

  for (let epoch = 0; epoch < epochs; epoch++) {
    const gradW: number[][] = Array.from({ length: numClasses }, () =>
      new Array<number>(numFeatures).fill(0)
    );
    const gradB: number[] = new Array<number>(numClasses).fill(0);

    for (let i = 0; i < XTrain.length; i++) {
      const x = XTrain[i];
      const target = yTrain[i];
      const logits = new Array<number>(numClasses).fill(0);
      for (let c = 0; c < numClasses; c++) {
        let z = biases[c];
        for (let j = 0; j < numFeatures; j++) {
          z += weights[c][j] * x[j];
        }
        logits[c] = z;
      }
      const probs = softmax(logits);
      for (let c = 0; c < numClasses; c++) {
        const err = probs[c] - (c === target ? 1 : 0);
        gradB[c] += err;
        for (let j = 0; j < numFeatures; j++) {
          gradW[c][j] += err * x[j];
        }
      }
    }

    const n = XTrain.length;
    for (let c = 0; c < numClasses; c++) {
      biases[c] -= learningRate * (gradB[c] / n);
      for (let j = 0; j < numFeatures; j++) {
        weights[c][j] -=
          learningRate * (gradW[c][j] / n + l2Lambda * weights[c][j]);
      }
    }
  }

  // Evaluate on held-out 20% validation set
  const confusionMatrix: number[][] = Array.from({ length: numClasses }, () =>
    new Array<number>(numClasses).fill(0)
  );

  let correct = 0;
  for (const row of valRows) {
    const x = normalize(row.features);
    const logits = weights.map(
      (w, c) => biases[c] + w.reduce((acc, weight, j) => acc + weight * x[j], 0)
    );
    const probs = softmax(logits);
    const predIdx = probs.indexOf(Math.max(...probs));
    const trueIdx = RISK_CLASSES.indexOf(row.label);
    confusionMatrix[trueIdx][predIdx] += 1;
    if (predIdx === trueIdx) {
      correct += 1;
    }
  }

  const perClassMetrics = {} as MLModelEvaluation['perClassMetrics'];
  let f1Sum = 0;
  for (let c = 0; c < numClasses; c++) {
    const tp = confusionMatrix[c][c];
    let fp = 0;
    let fn = 0;
    for (let k = 0; k < numClasses; k++) {
      if (k !== c) {
        fp += confusionMatrix[k][c];
        fn += confusionMatrix[c][k];
      }
    }
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    const support = confusionMatrix[c].reduce((a, b) => a + b, 0);
    f1Sum += f1;
    perClassMetrics[RISK_CLASSES[c]] = {
      precision: Number(precision.toFixed(3)),
      recall: Number(recall.toFixed(3)),
      f1: Number(f1.toFixed(3)),
      support,
    };
  }

  const evaluation: MLModelEvaluation = {
    accuracy: Number((correct / valRows.length).toFixed(3)),
    macroF1: Number((f1Sum / numClasses).toFixed(3)),
    trainSamples: trainRows.length,
    validationSamples: valRows.length,
    classes: RISK_CLASSES,
    confusionMatrix,
    perClassMetrics,
  };

  return {
    modelName: params.modelName,
    modelVersion: params.modelVersion,
    algorithm: 'L2-Regularized Multinomial Logistic Regression (Softmax)',
    datasetName: params.datasetName,
    datasetSize: params.rows.length,
    featureNames: params.featureNames,
    featureLabels: params.featureLabels,
    featureUnits: params.featureUnits,
    means,
    stds,
    weights,
    biases,
    evaluation,
    limitations: params.limitations,
    trainedAt: new Date().toISOString(),
  };
}

export function predictWithArtifact(
  artifact: TrainedLogisticModelArtifact,
  rawFeatures: number[]
): {
  riskLevel: RiskLevel;
  probabilities: ClassProbabilities;
  confidence: number;
  contributions: Array<{
    feature: string;
    label: string;
    value: number;
    unit: string;
    impactScore: number;
  }>;
} {
  const x = rawFeatures.map((val, j) => (val - artifact.means[j]) / (artifact.stds[j] || 1));
  const logits = artifact.weights.map(
    (w, c) => artifact.biases[c] + w.reduce((acc, weight, j) => acc + weight * x[j], 0)
  );
  const probs = softmax(logits);
  const maxProb = Math.max(...probs);
  const predIdx = probs.indexOf(maxProb);
  const riskLevel = RISK_CLASSES[predIdx];

  const contributions = artifact.featureNames
    .map((feat, j) => ({
      feature: feat,
      label: artifact.featureLabels[feat] ?? feat,
      value: rawFeatures[j],
      unit: artifact.featureUnits[feat] ?? '',
      impactScore: Number((artifact.weights[predIdx][j] * x[j]).toFixed(3)),
    }))
    .sort((a, b) => Math.abs(b.impactScore) - Math.abs(a.impactScore));

  return {
    riskLevel,
    probabilities: {
      Low: Number(probs[0].toFixed(3)),
      Medium: Number(probs[1].toFixed(3)),
      High: Number(probs[2].toFixed(3)),
    },
    confidence: Number(maxProb.toFixed(3)),
    contributions,
  };
}
