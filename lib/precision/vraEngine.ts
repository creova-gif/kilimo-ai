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

export interface LimeRequirementResult {
  isRequired: boolean;
  soilPh: number;
  targetPh: number;
  deficitPh: number;
  rateKgPerHa: number;
  totalLimeKg: number;
  bags50kg: number;
  estimatedCostKes: number;
  alertSeverity: 'CRITICAL' | 'WARNING' | 'OPTIMAL';
  recommendationSw: string;
  recommendationEn: string;
}

export interface FertilizerBlendItem {
  id: 'dap' | 'can' | 'npk' | 'lime';
  name: string;
  nameSw: string;
  formula: string;
  purpose: string;
  purposeSw: string;
  rateKgPerHa: number;
  totalKg: number;
  bags50kg: number;
  pricePerKgKes: number;
  totalCostKes: number;
}

export interface VraPrescriptionBlendsResult {
  targetYieldBagsPerHa: number;
  yieldAdjustmentFactor: number;
  blends: FertilizerBlendItem[];
  totalInputCostKes: number;
  limeRequirement: LimeRequirementResult;
}

/**
 * Calculates agricultural lime (CaCO3) requirement.
 * Triggers an alert when soil pH < 5.3 to prevent aluminum toxicity and nutrient lockup.
 */
export function calculateLimeRequirement(
  soilPh: number,
  areaHectares: number
): LimeRequirementResult {
  const targetPh = 5.8;
  const isRequired = soilPh < 5.3;

  if (!isRequired) {
    return {
      isRequired: false,
      soilPh,
      targetPh,
      deficitPh: 0,
      rateKgPerHa: 0,
      totalLimeKg: 0,
      bags50kg: 0,
      estimatedCostKes: 0,
      alertSeverity: 'OPTIMAL',
      recommendationSw:
        'Kiwango cha pH kiko sawa (5.3 - 6.5). Hakuna haja ya kuweka chokaa kwa sasa.',
      recommendationEn:
        'Soil pH is in the optimal range (5.3 - 6.5). No agricultural lime required.',
    };
  }

  const deficitPh = Number(Math.max(0, targetPh - soilPh).toFixed(2));
  // Dosage formula: ~1500 kg CaCO3 / ha per 1.0 unit pH deficit in volcanic loam
  const rateKgPerHa = Math.round(Math.max(500, deficitPh * 1500));
  const totalLimeKg = Math.round(rateKgPerHa * areaHectares);
  const bags50kg = Math.ceil(totalLimeKg / 50);
  const pricePerKgKes = 24; // KES 1,200 per 50kg bag
  const estimatedCostKes = totalLimeKg * pricePerKgKes;
  const alertSeverity = soilPh < 4.8 ? 'CRITICAL' : 'WARNING';

  const recommendationSw =
    soilPh < 4.8
      ? `TAHADHARI KALI: Udongo una tindikali kali (pH ${soilPh}). Hatari ya sumu ya alumini. Weka chokaa ya kilimo kilo ${rateKgPerHa.toLocaleString()}/ha (mifuko ${bags50kg.toLocaleString()}) wiki 3 kabla ya mbolea.`
      : `Udongo una tindikali kiasi (pH ${soilPh}). Weka chokaa ya kilimo kilo ${rateKgPerHa.toLocaleString()}/ha (mifuko ${bags50kg.toLocaleString()}) ili kuboresha ufyonzaji wa mbolea.`;

  const recommendationEn =
    soilPh < 4.8
      ? `CRITICAL ALERT: Severe soil acidity (pH ${soilPh}). High aluminum toxicity risk. Apply ${rateKgPerHa.toLocaleString()} kg/ha of agricultural lime CaCO3 (${bags50kg.toLocaleString()} bags) 3 weeks prior to fertilization.`
      : `Acidic soil alert (pH ${soilPh}). Apply ${rateKgPerHa.toLocaleString()} kg/ha agricultural lime CaCO3 (${bags50kg.toLocaleString()} bags) to raise pH toward optimal ${targetPh}.`;

  return {
    isRequired: true,
    soilPh,
    targetPh,
    deficitPh,
    rateKgPerHa,
    totalLimeKg,
    bags50kg,
    estimatedCostKes,
    alertSeverity,
    recommendationSw,
    recommendationEn,
  };
}

/**
 * Calculates tailored fertilizer blends (DAP, CAN, NPK 17:17:17, Lime)
 * based on VRA prescription nitrogen demand, soil pH, and target yield.
 */
export function calculateFertilizerBlends(
  summary: VraPrescriptionSummary,
  soilPh: number,
  targetYieldBagsPerHa = 20 // baseline target yield (20 bags/ha for East African Arabica)
): VraPrescriptionBlendsResult {
  const areaHa = summary.total_area_hectares;
  const baselineYield = 20;
  const yieldAdjustmentFactor = Number(
    Math.max(0.5, Math.min(2.5, targetYieldBagsPerHa / baselineYield)).toFixed(2)
  );

  // Base rates modulated by target yield factor and VRA vigor
  const dapRatePerHa = Math.round(75 * yieldAdjustmentFactor);
  const canRatePerHa = Math.round(125 * yieldAdjustmentFactor);
  const npkRatePerHa = Math.round(150 * yieldAdjustmentFactor);

  const dapTotalKg = Math.round(dapRatePerHa * areaHa);
  const canTotalKg = Math.round(canRatePerHa * areaHa);
  const npkTotalKg = Math.round(npkRatePerHa * areaHa);

  const limeReq = calculateLimeRequirement(soilPh, areaHa);

  const blends: FertilizerBlendItem[] = [
    {
      id: 'dap',
      name: 'DAP (18-46-0)',
      nameSw: 'DAP (18-46-0)',
      formula: '18N - 46P₂O₅ - 0K',
      purpose: 'Basal root development & phosphorus boost',
      purposeSw: 'Kukuza mizizi na kuongeza fosforasi wakati wa kupanda',
      rateKgPerHa: dapRatePerHa,
      totalKg: dapTotalKg,
      bags50kg: Math.ceil(dapTotalKg / 50),
      pricePerKgKes: 130, // KES 6,500 per bag
      totalCostKes: dapTotalKg * 130,
    },
    {
      id: 'can',
      name: 'CAN (26-0-0)',
      nameSw: 'CAN (26-0-0)',
      formula: '26N + 10CaO',
      purpose: 'Non-acidifying nitrogen top-dressing & calcium',
      purposeSw: 'Mbolea ya kukuzia isiyoongeza tindikali na kalsiamu',
      rateKgPerHa: canRatePerHa,
      totalKg: canTotalKg,
      bags50kg: Math.ceil(canTotalKg / 50),
      pricePerKgKes: 90, // KES 4,500 per bag
      totalCostKes: canTotalKg * 90,
    },
    {
      id: 'npk',
      name: 'NPK 17:17:17',
      nameSw: 'NPK 17:17:17',
      formula: '17N - 17P₂O₅ - 17K₂O',
      purpose: 'Balanced berry swelling & uniform canopy vigor',
      purposeSw: 'Kunenepisha matunda na kuboresha majani ya kahawa',
      rateKgPerHa: npkRatePerHa,
      totalKg: npkTotalKg,
      bags50kg: Math.ceil(npkTotalKg / 50),
      pricePerKgKes: 116, // KES 5,800 per bag
      totalCostKes: npkTotalKg * 116,
    },
  ];

  if (limeReq.isRequired) {
    blends.push({
      id: 'lime',
      name: 'Agricultural Lime (CaCO₃)',
      nameSw: 'Chokaa ya Kilimo (CaCO₃)',
      formula: 'CaCO₃ (85% CCE)',
      purpose: 'Soil de-acidification & calcium restoration',
      purposeSw: 'Kupunguza tindikali na kurudisha kalsiamu udongoni',
      rateKgPerHa: limeReq.rateKgPerHa,
      totalKg: limeReq.totalLimeKg,
      bags50kg: limeReq.bags50kg,
      pricePerKgKes: 24, // KES 1,200 per bag
      totalCostKes: limeReq.estimatedCostKes,
    });
  }

  const totalInputCostKes = blends.reduce((sum, b) => sum + b.totalCostKes, 0);

  return {
    targetYieldBagsPerHa,
    yieldAdjustmentFactor,
    blends,
    totalInputCostKes,
    limeRequirement: limeReq,
  };
}
