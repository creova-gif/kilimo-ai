/**
 * Copernicus / Sentinel-2 Satellite Earth Observation Service Test Suite
 *
 * Verifies:
 * 1. WGS84 polygon validation & 6-decimal normalization (TRACES-NT / EUDR spec).
 * 2. Multi-temporal canopy cover loss and NDVI delta evaluation against statutory EUDR limits.
 * 3. Cryptographic Satellite Audit Report generation, SHA-256 integrity hashing, and tamper detection.
 * 4. Deterministic observation fetching and offline fallback without downloading raw GeoTIFF rasters.
 */

import {
  validatePolygonWgs84,
  evaluateEudrCanopyLoss,
  generateSatelliteAuditReport,
  verifySatelliteAuditReport,
  computeReportChecksum as _computeReportChecksum,
  fetchCopernicusObservation,
} from '../lib/compliance/copernicusService';

describe('Copernicus / Sentinel-2 Earth Observation Service', () => {
  // Sample valid coffee plot coordinates in Moshi, Kilimanjaro region, Tanzania
  const sampleValidPlot: [number, number][] = [
    [-3.3164, 37.3482],
    [-3.3175, 37.3491],
    [-3.3182, 37.3478],
    [-3.3164, 37.3482],
  ];

  // ==========================================================================
  // 1. WGS84 Polygon Validation & Coordinate Normalization
  // ==========================================================================
  describe('validatePolygonWgs84', () => {
    it('accepts valid WGS84 polygon coordinates and normalizes to 6 decimal places', () => {
      const highPrecisionCoordinates: [number, number][] = [
        [-3.31640012345, 37.34820098765],
        [-3.31750055555, 37.34910044444],
        [-3.31820088888, 37.34780022222],
        [-3.31640012345, 37.34820098765],
      ];

      const result = validatePolygonWgs84(highPrecisionCoordinates);

      expect(result.isValid).toBe(true);
      expect(result.error).toBeUndefined();
      expect(result.normalizedCoordinates).toHaveLength(4);

      // Verify 6-decimal rounding (~11cm spatial accuracy)
      expect(result.normalizedCoordinates[0]).toEqual([-3.3164, 37.348201]);
      expect(result.normalizedCoordinates[1]).toEqual([-3.317501, 37.3491]);
      expect(result.normalizedCoordinates[2]).toEqual([-3.318201, 37.3478]);
      expect(result.normalizedCoordinates[3]).toEqual([-3.3164, 37.348201]);
    });

    it('rejects polygons with fewer than 3 vertices', () => {
      const twoPoints: [number, number][] = [
        [-3.3164, 37.3482],
        [-3.3175, 37.3491],
      ];

      const result = validatePolygonWgs84(twoPoints);
      expect(result.isValid).toBe(false);
      expect(result.error).toMatch(/at least 3 coordinate vertices/i);
      expect(result.normalizedCoordinates).toHaveLength(0);
    });

    it('rejects polygons exceeding the TRACES-NT limit of 500 vertices', () => {
      // Construct a polygon with 501 vertices
      const oversizedPolygon: [number, number][] = [];
      for (let i = 0; i <= 500; i++) {
        oversizedPolygon.push([-3.3 + i * 0.0001, 37.3 + i * 0.0001]);
      }

      expect(oversizedPolygon.length).toBe(501);
      const result = validatePolygonWgs84(oversizedPolygon);

      expect(result.isValid).toBe(false);
      expect(result.error).toMatch(/exceeds TRACES-NT limit of 500/i);
    });

    it('rejects coordinates with latitude out of WGS84 bounds [-90, 90]', () => {
      const invalidLatNorth: [number, number][] = [
        [91.5, 37.3482],
        [-3.3175, 37.3491],
        [-3.3182, 37.3478],
      ];
      const resultNorth = validatePolygonWgs84(invalidLatNorth);
      expect(resultNorth.isValid).toBe(false);
      expect(resultNorth.error).toMatch(/latitude 91.5 .* outside valid WGS84 range/i);

      const invalidLatSouth: [number, number][] = [
        [-95.0, 37.3482],
        [-3.3175, 37.3491],
        [-3.3182, 37.3478],
      ];
      const resultSouth = validatePolygonWgs84(invalidLatSouth);
      expect(resultSouth.isValid).toBe(false);
      expect(resultSouth.error).toMatch(/latitude -95 .* outside valid WGS84 range/i);
    });

    it('rejects coordinates with longitude out of WGS84 bounds [-180, 180]', () => {
      const invalidLonEast: [number, number][] = [
        [-3.3164, 185.0],
        [-3.3175, 37.3491],
        [-3.3182, 37.3478],
      ];
      const resultEast = validatePolygonWgs84(invalidLonEast);
      expect(resultEast.isValid).toBe(false);
      expect(resultEast.error).toMatch(/longitude 185 .* outside valid WGS84 range/i);

      const invalidLonWest: [number, number][] = [
        [-3.3164, -181.2],
        [-3.3175, 37.3491],
        [-3.3182, 37.3478],
      ];
      const resultWest = validatePolygonWgs84(invalidLonWest);
      expect(resultWest.isValid).toBe(false);
      expect(resultWest.error).toMatch(/longitude -181.2 .* outside valid WGS84 range/i);
    });

    it('rejects coordinates with NaN or non-numeric values', () => {
      const nanPolygon = [
        [-3.3164, 37.3482],
        [NaN, 37.3491],
        [-3.3182, 37.3478],
      ] as [number, number][];

      const result = validatePolygonWgs84(nanPolygon);
      expect(result.isValid).toBe(false);
      expect(result.error).toMatch(/invalid or non-numeric/i);
    });
  });

  // ==========================================================================
  // 2. EUDR Canopy Loss & NDVI Delta Evaluation
  // ==========================================================================
  describe('evaluateEudrCanopyLoss', () => {
    it('returns VERIFIED_COMPLIANT when canopy loss is well within statutory threshold (<=10%)', () => {
      // Baseline 85% canopy, Current 82.5% canopy -> 2.5% loss
      const evaluation = evaluateEudrCanopyLoss(85.0, 82.5, 0.78, 0.76);

      expect(evaluation.status).toBe('VERIFIED_COMPLIANT');
      expect(evaluation.canopyLossPct).toBe(2.5);
      expect(evaluation.ndviDelta).toBe(-0.02);
      expect(evaluation.reason).toContain('compliant EUDR statutory limits');
    });

    it('returns VERIFIED_COMPLIANT at the exact boundary condition of 10.0% canopy loss', () => {
      // Baseline 80.0% canopy, Current 70.0% canopy -> exactly 10.0% loss
      const evaluation = evaluateEudrCanopyLoss(80.0, 70.0, 0.75, 0.7);

      expect(evaluation.status).toBe('VERIFIED_COMPLIANT');
      expect(evaluation.canopyLossPct).toBe(10.0);
      expect(evaluation.ndviDelta).toBe(-0.05);
      expect(evaluation.reason).toContain('<=10.0% canopy loss post-2020 cutoff');
    });

    it('returns EUDR_NON_COMPLIANT when canopy loss strictly exceeds 10.0%', () => {
      // Baseline 80.0% canopy, Current 69.5% canopy -> 10.5% loss
      const evaluation = evaluateEudrCanopyLoss(80.0, 69.5, 0.75, 0.62);

      expect(evaluation.status).toBe('EUDR_NON_COMPLIANT');
      expect(evaluation.canopyLossPct).toBe(10.5);
      expect(evaluation.ndviDelta).toBe(-0.13);
      expect(evaluation.reason).toContain('exceeds statutory EUDR threshold of 10.0%');
    });

    it('triggers EUDR_NON_COMPLIANT immediately on severe deforestation event', () => {
      // Baseline 90.0% forest canopy, Current 35.0% canopy -> 55.0% loss
      const evaluation = evaluateEudrCanopyLoss(90.0, 35.0, 0.85, 0.38);

      expect(evaluation.status).toBe('EUDR_NON_COMPLIANT');
      expect(evaluation.canopyLossPct).toBe(55.0);
      expect(evaluation.ndviDelta).toBe(-0.47);
    });

    it('returns NEEDS_MANUAL_REVIEW when severe NDVI drop occurs despite nominal canopy cover', () => {
      // Canopy loss is only 4.0% (within 10%), but NDVI dropped from 0.80 to 0.50 (-0.30 drop)
      // Indicates potential understory clearing, herbicide spraying, or sensor artifact
      const evaluation = evaluateEudrCanopyLoss(80.0, 76.0, 0.8, 0.5);

      expect(evaluation.status).toBe('NEEDS_MANUAL_REVIEW');
      expect(evaluation.canopyLossPct).toBe(4.0);
      expect(evaluation.ndviDelta).toBe(-0.3);
      expect(evaluation.reason).toMatch(/requires agronomist ground validation/i);
    });

    it('returns NEEDS_MANUAL_REVIEW on borderline canopy loss (>8%) with substantial NDVI drop', () => {
      // Canopy loss 8.5%, NDVI drop -0.18
      const evaluation = evaluateEudrCanopyLoss(75.0, 66.5, 0.72, 0.54);

      expect(evaluation.status).toBe('NEEDS_MANUAL_REVIEW');
      expect(evaluation.canopyLossPct).toBe(8.5);
      expect(evaluation.ndviDelta).toBe(-0.18);
    });

    it('handles canopy gain / reforestation (current > baseline) as zero loss and VERIFIED_COMPLIANT', () => {
      // Agroforestry plot planting additional shade trees
      const evaluation = evaluateEudrCanopyLoss(60.0, 75.0, 0.65, 0.78);

      expect(evaluation.status).toBe('VERIFIED_COMPLIANT');
      expect(evaluation.canopyLossPct).toBe(0);
      expect(evaluation.ndviDelta).toBe(0.13);
    });

    it('handles non-numeric inputs gracefully with NEEDS_MANUAL_REVIEW', () => {
      const evaluation = evaluateEudrCanopyLoss(NaN, 50, 0.7, 0.6);

      expect(evaluation.status).toBe('NEEDS_MANUAL_REVIEW');
      expect(evaluation.reason).toMatch(/invalid or non-numeric/i);
    });
  });

  // ==========================================================================
  // 3. Cryptographic Satellite Audit Report Generation & Immutability
  // ==========================================================================
  describe('generateSatelliteAuditReport & Cryptographic Verification', () => {
    const reportParams = {
      parcelId: 'plot_moshi_south_42',
      operatorEori: 'NL123456789',
      coordinates: sampleValidPlot,
      baselineObservation: {
        date: '2020-11-20T09:30:00Z',
        canopyCoverPct: 84.5,
        ndvi: 0.775,
        cloudCoverPct: 1.2,
      },
      currentObservation: {
        date: '2026-11-05T09:30:00Z',
        canopyCoverPct: 83.0,
        ndvi: 0.761,
        cloudCoverPct: 0.5,
      },
      tileRef: 'T37MBV_20261105',
    };

    it('generates a complete audit report with sensor metadata and valid SHA-256 checksum', () => {
      const report = generateSatelliteAuditReport(reportParams);

      expect(report.reportId).toMatch(/^sat_rep_plot_moshi_south_42_/);
      expect(report.parcelId).toBe('plot_moshi_south_42');
      expect(report.operatorEori).toBe('NL123456789');
      expect(report.status).toBe('VERIFIED_COMPLIANT');
      expect(report.eudrCutoffDate).toBe('2020-12-31');

      // Sensor metadata conforms to Sentinel-2 MSI Level-2A specification
      expect(report.sensor.platform).toBe('Sentinel-2');
      expect(report.sensor.instrument).toBe('MSI Level-2A');
      expect(report.sensor.productLevel).toBe('Level-2A');
      expect(report.sensor.resolutionMeters).toBe(10);
      expect(report.sensor.bands).toEqual(['B02', 'B03', 'B04', 'B08']);
      expect(report.sensor.provider).toBe('Copernicus Data Space Ecosystem');
      expect(report.sensor.tileRef).toBe('T37MBV_20261105');

      // Architectural Invariant check
      expect(report.rawRasterDownloaded).toBe(false);

      // Verify SHA-256 hash formatting (64 hex characters)
      expect(report.checksumSha256).toMatch(/^[0-9a-f]{64}$/);

      // Cryptographic verification passes
      const isValidSignature = verifySatelliteAuditReport(report);
      expect(isValidSignature).toBe(true);
    });

    it('detects tampering and rejects altered reports', () => {
      const report = generateSatelliteAuditReport(reportParams);

      // Verify clean report passes
      expect(verifySatelliteAuditReport(report)).toBe(true);

      // Malicious tampering: change status from VERIFIED_COMPLIANT to forged status or alter canopyLossPct
      const tamperedReport = {
        ...report,
        metrics: {
          ...report.metrics,
          canopyLossPct: 0.0, // altered from 1.5 to 0.0
        },
      };

      expect(verifySatelliteAuditReport(tamperedReport)).toBe(false);

      // Malicious tampering: alter coordinates
      const tamperedCoords = {
        ...report,
        polygon: {
          ...report.polygon,
          coordinates: [
            [0, 0],
            [1, 1],
            [0, 1],
          ] as [number, number][],
        },
      };
      expect(verifySatelliteAuditReport(tamperedCoords)).toBe(false);
    });

    it('throws error when generating report with invalid polygon geometry', () => {
      const invalidParams = {
        ...reportParams,
        coordinates: [[-3.3, 37.3]] as [number, number][], // Only 1 vertex
      };

      expect(() => generateSatelliteAuditReport(invalidParams)).toThrow(
        /Invalid polygon geometry/i
      );
    });

    it('marks report as EUDR_NON_COMPLIANT when baseline to current shows canopy destruction', () => {
      const deforestedParams = {
        ...reportParams,
        baselineObservation: {
          date: '2020-11-20T09:30:00Z',
          canopyCoverPct: 85.0,
          ndvi: 0.8,
        },
        currentObservation: {
          date: '2026-11-05T09:30:00Z',
          canopyCoverPct: 62.0, // 23% loss (>10%)
          ndvi: 0.52,
        },
      };

      const report = generateSatelliteAuditReport(deforestedParams);

      expect(report.status).toBe('EUDR_NON_COMPLIANT');
      expect(report.metrics.canopyLossPct).toBe(23.0);
      expect(verifySatelliteAuditReport(report)).toBe(true);
    });
  });

  // ==========================================================================
  // 4. Copernicus Observation Fetch & Deterministic Offline Fallback
  // ==========================================================================
  describe('fetchCopernicusObservation', () => {
    it('returns deterministic offline fallback when no API key is provided', async () => {
      const result = await fetchCopernicusObservation('parcel_coffee_arusha_01', sampleValidPlot);

      expect(result.parcelId).toBe('parcel_coffee_arusha_01');
      expect(result.source).toBe('DETERMINISTIC_FALLBACK');
      expect(result.rawRasterDownloaded).toBe(false);

      // Multi-temporal observations
      expect(result.baselineObservation.date).toBe('2020-11-15T10:00:00Z');
      expect(result.baselineObservation.canopyCoverPct).toBeGreaterThan(0);
      expect(result.baselineObservation.ndvi).toBeGreaterThan(0);
      expect(result.currentObservation.date).toBe('2026-11-01T10:00:00Z');

      // Sensor metadata
      expect(result.sensor.platform).toBe('Sentinel-2');
      expect(result.sensor.resolutionMeters).toBe(10);
    });

    it('returns MOCK observation when mockFallback option is enabled', async () => {
      const result = await fetchCopernicusObservation('parcel_test_mock_123', sampleValidPlot, {
        mockFallback: true,
      });

      expect(result.source).toBe('MOCK');
      expect(result.rawRasterDownloaded).toBe(false);
      expect(result.normalizedCoordinates).toHaveLength(4);
    });

    it('generates reproducible results for the same parcelId in deterministic mode', async () => {
      const runA = await fetchCopernicusObservation('parcel_deterministic_test', sampleValidPlot);
      const runB = await fetchCopernicusObservation('parcel_deterministic_test', sampleValidPlot);

      expect(runA.baselineObservation).toEqual(runB.baselineObservation);
      expect(runA.currentObservation).toEqual(runB.currentObservation);
    });

    it('simulates deforested plot (>10% loss) when parcelId flags non-compliance', async () => {
      const result = await fetchCopernicusObservation(
        'parcel_non_compliant_clearing_01',
        sampleValidPlot,
        { mockFallback: true }
      );

      const evaluation = evaluateEudrCanopyLoss(
        result.baselineObservation.canopyCoverPct,
        result.currentObservation.canopyCoverPct,
        result.baselineObservation.ndvi,
        result.currentObservation.ndvi
      );

      expect(evaluation.status).toBe('EUDR_NON_COMPLIANT');
      expect(evaluation.canopyLossPct).toBeGreaterThan(10.0);
    });

    it('gracefully falls back when API call encounters network error or invalid endpoint', async () => {
      // Provide an invalid endpoint with an apiKey to trigger the network catch block
      const result = await fetchCopernicusObservation(
        'parcel_network_fallback_99',
        sampleValidPlot,
        {
          apiKey: 'test-copernicus-token',
          endpointUrl: 'http://127.0.0.1:59999/non-existent-copernicus-endpoint',
        }
      );

      expect(result.source).toBe('DETERMINISTIC_FALLBACK');
      expect(result.parcelId).toBe('parcel_network_fallback_99');
      expect(result.rawRasterDownloaded).toBe(false);
    });

    it('rejects observation request if coordinates are invalid', async () => {
      const badCoordinates: [number, number][] = [
        [-3.31, 37.34], // only 1 vertex
      ];

      await expect(fetchCopernicusObservation('parcel_bad_coords', badCoordinates)).rejects.toThrow(
        /Invalid polygon coordinates/i
      );
    });
  });
});
