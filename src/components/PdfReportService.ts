import { jsPDF } from 'jspdf';
import { IntegratedTelemetrySnapshot, RiskLevel } from '../types/astro';

export interface PdfReportPayload {
  reportCode?: string;
  title: string;
  disasterCategory: string;
  locationName: string;
  lat: number;
  lon: number;
  riskLevel: RiskLevel;
  dataStatus: string;
  observedAt: string;
  sources: string[];
  observations: Array<{ label: string; value: string }>;
  mlSummary: string;
  limitations: string[];
}

export function downloadAstroPdfReport(payload: PdfReportPayload): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 44;
  let y = 50;

  doc.setFillColor(10, 14, 24);
  doc.rect(0, 0, 595, 92, 'F');

  doc.setTextColor(6, 182, 212);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('ASTRO — SATELLITE DISASTER INTELLIGENCE REPORT', margin, 40);

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `Category: ${payload.disasterCategory}  |  Location: ${payload.locationName} (${payload.lat.toFixed(
      3
    )}, ${payload.lon.toFixed(3)})`,
    margin,
    60
  );
  doc.text(
    `Generated: ${new Date().toISOString()}  |  Data Status: ${payload.dataStatus}`,
    margin,
    75
  );

  y = 120;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(payload.title, margin, y);
  y += 20;

  doc.setFontSize(10.5);
  doc.text(`Assessed Risk Classification: ${payload.riskLevel.toUpperCase()}`, margin, y);
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Latest Observation Timestamp: ${payload.observedAt}`, margin, y);
  y += 22;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('1. Observed Meteorological & Satellite Telemetry', margin, y);
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);

  for (const row of payload.observations) {
    if (y > 740) {
      doc.addPage();
      y = 50;
    }
    doc.text(`${row.label}: ${row.value}`, margin + 8, y);
    y += 15;
  }

  y += 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('2. Machine Learning Prediction & Explanation', margin, y);
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const mlLines = doc.splitTextToSize(payload.mlSummary, 505) as string[];
  doc.text(mlLines, margin + 8, y);
  y += mlLines.length * 13 + 14;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('3. Verified Data Sources', margin, y);
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  for (const src of payload.sources) {
    doc.text(`- ${src}`, margin + 8, y);
    y += 14;
  }

  y += 12;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('4. Model Limitations & Decision-Support Notice', margin, y);
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  for (const lim of payload.limitations) {
    const wrapped = doc.splitTextToSize(`- ${lim}`, 505) as string[];
    if (y + wrapped.length * 12 > 760) {
      doc.addPage();
      y = 50;
    }
    doc.text(wrapped, margin + 8, y);
    y += wrapped.length * 12 + 4;
  }

  const disclaimer =
    'DISCLAIMER: ASTRO is a satellite and ML decision-support system. It does NOT replace official government emergency alerts or directives from IMD, CWC, NDMA, or local rescue authorities.';
  const discLines = doc.splitTextToSize(disclaimer, 505) as string[];
  y += 10;
  if (y + 40 > 780) {
    doc.addPage();
    y = 50;
  }
  doc.setFont('helvetica', 'bold');
  doc.text(discLines, margin, y);

  const safeSlug = payload.locationName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const catSlug = payload.disasterCategory.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  doc.save(`ASTRO_${catSlug}_${safeSlug}.pdf`);
}

export function buildPayloadFromSnapshot(
  snapshot: IntegratedTelemetrySnapshot,
  category: 'Flood' | 'Forest Fire' | 'Cyclone' | 'Integrated Rescue'
): PdfReportPayload {
  const pred =
    category === 'Flood'
      ? snapshot.predictions.flood
      : category === 'Forest Fire'
        ? snapshot.predictions.fire
        : category === 'Cyclone'
          ? snapshot.predictions.cyclone
          : snapshot.predictions.flood;

  const riskLevel =
    category === 'Integrated Rescue' ? snapshot.overallRisk : pred.riskLevel;

  return {
    title: `ASTRO ${category} Assessment — ${snapshot.location.name}`,
    disasterCategory: category,
    locationName: `${snapshot.location.name}, ${snapshot.location.region}`,
    lat: snapshot.location.lat,
    lon: snapshot.location.lon,
    riskLevel,
    dataStatus: snapshot.appMode,
    observedAt: snapshot.weather.observedAt,
    sources: [
      snapshot.weather.source,
      snapshot.riverFlood.source,
      snapshot.fire.source,
      snapshot.cyclone.source,
    ],
    observations: [
      {
        label: '24h Cumulative Rainfall',
        value:
          snapshot.weather.rainfall24hMm !== null
            ? `${snapshot.weather.rainfall24hMm} mm`
            : 'Unavailable',
      },
      {
        label: '72h Rainfall Window',
        value:
          snapshot.weather.rainfall72hMm !== null
            ? `${snapshot.weather.rainfall72hMm} mm`
            : 'Unavailable',
      },
      {
        label: 'River Discharge (GloFAS)',
        value:
          snapshot.riverFlood.riverDischargeM3s !== null
            ? `${snapshot.riverFlood.riverDischargeM3s} m³/s (${snapshot.riverFlood.dischargeRatio}x mean)`
            : 'Unavailable',
      },
      {
        label: 'Temperature / Relative Humidity',
        value: `${snapshot.weather.temperatureC ?? 'N/A'} °C / ${
          snapshot.weather.humidityPct ?? 'N/A'
        } %`,
      },
      {
        label: 'Wind Speed / Gusts / MSL Pressure',
        value: `${snapshot.weather.windSpeedKmh ?? 'N/A'} km/h / ${
          snapshot.weather.windGustsKmh ?? 'N/A'
        } km/h / ${snapshot.weather.pressureHpa ?? 'N/A'} hPa`,
      },
      {
        label: 'Satellite Fire Hotspots (<=250 km)',
        value: `${snapshot.fire.nearbyHotspotsCount} detected`,
      },
      {
        label: 'Active NASA EONET Storm Systems (<=1200 km)',
        value: `${snapshot.cyclone.nearbyStormEvents.length} observed`,
      },
    ],
    mlSummary:
      category === 'Integrated Rescue'
        ? `Flood: ${snapshot.predictions.flood.riskLevel} (${Math.round(
            snapshot.predictions.flood.confidence * 100
          )}%) | Fire: ${snapshot.predictions.fire.riskLevel} (${Math.round(
            snapshot.predictions.fire.confidence * 100
          )}%) | Cyclone: ${snapshot.predictions.cyclone.riskLevel} (${Math.round(
            snapshot.predictions.cyclone.confidence * 100
          )}%). ${pred.explanation}`
        : `${pred.modelName} v${pred.modelVersion} — Risk: ${
            pred.riskLevel
          } (Confidence ${Math.round(pred.confidence * 100)}%, Probabilities: Low ${Math.round(
            pred.probabilities.Low * 100
          )}%, Med ${Math.round(pred.probabilities.Medium * 100)}%, High ${Math.round(
            pred.probabilities.High * 100
          )}%). ${pred.explanation}`,
    limitations: pred.limitations,
  };
}
