import {
  generateVraPrescription,
  GridSample,
} from '../lib/precision/vraEngine';

describe('Variable Rate Application (VRA) Fertilizer Engine', () => {
  const sampleGrid: GridSample[] = [
    // High vigor zone (NDVI >= 0.65)
    { cell_id: 'c1', lat: -3.315, lon: 37.345, ndvi: 0.72 },
    { cell_id: 'c2', lat: -3.315, lon: 37.346, ndvi: 0.68 },
    // Medium vigor zone (0.45 <= NDVI < 0.65)
    { cell_id: 'c3', lat: -3.316, lon: 37.345, ndvi: 0.55 },
    { cell_id: 'c4', lat: -3.316, lon: 37.346, ndvi: 0.48 },
    // Low vigor remedial zone (0.20 <= NDVI < 0.45)
    { cell_id: 'c5', lat: -3.317, lon: 37.345, ndvi: 0.35 },
    // Non-crop / road / bare rock (NDVI < 0.20)
    { cell_id: 'c6', lat: -3.317, lon: 37.346, ndvi: 0.12 },
  ];

  it('generates multi-zone VRA prescription with zero fertilizer on non-crop cells', () => {
    // 6 cells * 0.25 ha = 1.5 hectares total
    const result = generateVraPrescription('estate_kilimanjaro_42', 'coffee', sampleGrid, 0.25);

    expect(result.farm_id).toBe('estate_kilimanjaro_42');
    expect(result.crop).toBe('coffee');
    expect(result.total_area_hectares).toBe(1.5);
    expect(result.zones).toHaveLength(4);

    const nonCropZone = result.zones.find((z) => z.vigor_tier === 'NON_CROP');
    expect(nonCropZone).toBeDefined();
    expect(nonCropZone?.recommended_n_rate_kg_per_ha).toBe(0);
    expect(nonCropZone?.total_nitrogen_kg).toBe(0);

    const highZone = result.zones.find((z) => z.vigor_tier === 'HIGH');
    expect(highZone?.recommended_n_rate_kg_per_ha).toBe(105); // 140 * 0.75 = 105
  });

  it('calculates significant nitrogen and cost savings compared to blanket baseline', () => {
    const result = generateVraPrescription('estate_kilimanjaro_42', 'coffee', sampleGrid, 0.25);

    // Blanket = 1.5 ha * 140 kg/ha = 210 kg
    expect(result.blanket_application_baseline_kg).toBe(210);
    // VRA total:
    // High (0.5 ha * 105 = 52.5) + Med (0.5 ha * 140 = 70) + Low (0.25 ha * 175 = 43.75) + Non (0) = 166.25 -> 166.3 kg
    expect(result.total_nitrogen_kg).toBeLessThan(result.blanket_application_baseline_kg);
    expect(result.nitrogen_saved_kg).toBeGreaterThan(30);
    expect(result.cost_savings_usd).toBeGreaterThan(25);
  });

  it('outputs valid GeoJSON Point FeatureCollection for tractor controller displays', () => {
    const result = generateVraPrescription('estate_kilimanjaro_42', 'tea', sampleGrid, 0.25);

    expect(result.geojson_feature_collection.type).toBe('FeatureCollection');
    expect(result.geojson_feature_collection.features).toHaveLength(6);

    const firstFeature = result.geojson_feature_collection.features[0];
    expect(firstFeature.geometry.coordinates).toEqual([37.345, -3.315]);
    expect(firstFeature.properties.vigor).toBe('HIGH');
    expect(firstFeature.properties.rate_n_kg_ha).toBe(113); // 150 * 0.75 = 112.5 -> 113
  });

  it('throws helpful error if grid samples array is empty', () => {
    expect(() => generateVraPrescription('estate_empty', 'maize', [])).toThrow(
      /At least one grid sample is required/
    );
  });
});
