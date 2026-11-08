export type CropVraType = 'coffee' | 'tea' | 'maize' | 'avocado';

export interface GridSample {
  cell_id: string;
  lat: number;
  lon: number;
  ndvi: number; // -1.0 to +1.0
  soil_moisture_percent?: number;
}

export interface VraPrescriptionZone {
  zone_id: string;
  vigor_tier: 'HIGH' | 'MEDIUM' | 'LOW' | 'NON_CROP';
  avg_ndvi: number;
  cell_count: number;
  area_hectares: number;
  recommended_n_rate_kg_per_ha: number; // Nitrogen rate
  recommended_k_rate_kg_per_ha: number; // Potassium rate
  total_nitrogen_kg: number;
}

export interface VraPrescriptionSummary {
  farm_id: string;
  crop: CropVraType;
  total_area_hectares: number;
  zones: VraPrescriptionZone[];
  total_nitrogen_kg: number;
  blanket_application_baseline_kg: number;
  nitrogen_saved_kg: number;
  cost_savings_usd: number; // assuming standard $0.90 / kg N cost
  geojson_feature_collection: {
    type: 'FeatureCollection';
    features: Array<{
      type: 'Feature';
      geometry: {
        type: 'Point';
        coordinates: [number, number]; // [lon, lat]
      };
      properties: {
        cell_id: string;
        ndvi: number;
        vigor: string;
        rate_n_kg_ha: number;
      };
    }>;
  };
}

// Baseline blanket application rates (kg N / ha) for uniform commercial application
const BLANKET_BASELINE_RATES: Record<CropVraType, number> = {
  coffee: 140,
  tea: 150,
  maize: 120,
  avocado: 110,
};

/**
 * Deterministic Variable Rate Application (VRA) Prescription Engine.
 * Segregates field sensor / satellite NDVI grid cells into agronomic management zones,
 * calculates optimal variable nutrient rates, and outputs GeoJSON precision maps.
 */
export function generateVraPrescription(
  farmId: string,
  crop: CropVraType,
  samples: GridSample[],
  cellAreaHectares = 0.25 // Default 50m x 50m grid cell = 0.25 ha
): VraPrescriptionSummary {
  if (!samples || samples.length === 0) {
    throw new Error('At least one grid sample is required to generate VRA prescriptions');
  }

  const highCells: GridSample[] = [];
  const medCells: GridSample[] = [];
  const lowCells: GridSample[] = [];
  const nonCropCells: GridSample[] = [];

  for (const s of samples) {
    if (s.ndvi >= 0.65) {
      highCells.push(s);
    } else if (s.ndvi >= 0.45) {
      medCells.push(s);
    } else if (s.ndvi >= 0.2) {
      lowCells.push(s);
    } else {
      nonCropCells.push(s);
    }
  }

  const baseRate = BLANKET_BASELINE_RATES[crop] ?? 120;

  // Rate adjustments per zone:
  // High vigor: -25% (maintenance)
  // Med vigor: standard base rate
  // Low vigor: +25% remedial booster
  // Non-crop (bare/water): 0 kg
  const highRate = Math.round(baseRate * 0.75);
  const medRate = baseRate;
  const lowRate = Math.round(baseRate * 1.25);
  const nonCropRate = 0;

  const buildZone = (
    zoneId: string,
    tier: 'HIGH' | 'MEDIUM' | 'LOW' | 'NON_CROP',
    cells: GridSample[],
    rateN: number
  ): VraPrescriptionZone => {
    const count = cells.length;
    const area = count * cellAreaHectares;
    const avgNdvi = count > 0 ? cells.reduce((acc, c) => acc + c.ndvi, 0) / count : 0;
    const totalN = area * rateN;
    const rateK = Math.round(rateN * 0.7); // standard N:K balance

    return {
      zone_id: zoneId,
      vigor_tier: tier,
      avg_ndvi: Number(avgNdvi.toFixed(3)),
      cell_count: count,
      area_hectares: Number(area.toFixed(2)),
      recommended_n_rate_kg_per_ha: rateN,
      recommended_k_rate_kg_per_ha: rateK,
      total_nitrogen_kg: Number(totalN.toFixed(1)),
    };
  };

  const zones: VraPrescriptionZone[] = [
    buildZone('zone_high_vigor', 'HIGH', highCells, highRate),
    buildZone('zone_medium_vigor', 'MEDIUM', medCells, medRate),
    buildZone('zone_low_vigor', 'LOW', lowCells, lowRate),
    buildZone('zone_non_crop', 'NON_CROP', nonCropCells, nonCropRate),
  ].filter((z) => z.cell_count > 0);

  const totalArea = samples.length * cellAreaHectares;
  const totalNitrogenKg = zones.reduce((acc, z) => acc + z.total_nitrogen_kg, 0);
  const blanketTotalKg = totalArea * baseRate;
  const nitrogenSavedKg = Math.max(0, Number((blanketTotalKg - totalNitrogenKg).toFixed(1)));
  const costSavingsUsd = Number((nitrogenSavedKg * 0.9).toFixed(2)); // $0.90 / kg N

  // Build GeoJSON FeatureCollection for tractor controller displays
  const features = samples.map((s) => {
    let vigor = 'NON_CROP';
    let rate = nonCropRate;
    if (s.ndvi >= 0.65) {
      vigor = 'HIGH';
      rate = highRate;
    } else if (s.ndvi >= 0.45) {
      vigor = 'MEDIUM';
      rate = medRate;
    } else if (s.ndvi >= 0.2) {
      vigor = 'LOW';
      rate = lowRate;
    }

    return {
      type: 'Feature' as const,
      geometry: {
        type: 'Point' as const,
        coordinates: [s.lon, s.lat] as [number, number],
      },
      properties: {
        cell_id: s.cell_id,
        ndvi: s.ndvi,
        vigor,
        rate_n_kg_ha: rate,
      },
    };
  });

  return {
    farm_id: farmId,
    crop,
    total_area_hectares: Number(totalArea.toFixed(2)),
    zones,
    total_nitrogen_kg: Number(totalNitrogenKg.toFixed(1)),
    blanket_application_baseline_kg: Number(blanketTotalKg.toFixed(1)),
    nitrogen_saved_kg: nitrogenSavedKg,
    cost_savings_usd: costSavingsUsd,
    geojson_feature_collection: {
      type: 'FeatureCollection',
      features,
    },
  };
}
