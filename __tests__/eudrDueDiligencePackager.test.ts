/**
 * Kilimo AI — EUDR Satellite Due Diligence Packager Test Suite
 *
 * Verifies:
 * 1. Packaging single and multi-plot wet mill cherry intake deliveries into EUDR DDS packets.
 * 2. Polygon ring validation (closure, min 4 points, max 500 points, boundary limits, normalization).
 * 3. Copernicus Sentinel-2 satellite audit status integration (flagging canopy loss > cutoff threshold).
 * 4. Accurate calculation of total net mass and HS commodity code mapping.
 * 5. TRACES-NT XML format validation, tags, namespace headers, and XML escaping.
 * 6. Cryptographic checksum SHA-256 generation and packet verification.
 */

import {
  packageIntakeBatchForEudr,
  generateTracesNtPacketFile,
  validateEudrPacketIntegrity,
  validateEudrPolygonRing,
  calculatePolygonAreaHectares,
  getHsCommodityCode,
  evaluatePlotSatelliteCompliance,
  verifyEudrDdsResultIntegrity,
  createIntakeTicketsFromDeliveries,
  EudrBatchPackagingParams,
  FarmPlotInput,
  IntakeTicketInput,
  WetMillCooperativeInfo,
} from '../lib/compliance/eudrDueDiligencePackager';
import { InvalidGeometryError, GeoCoordinate } from '../lib/compliance/tracesXmlGenerator';

describe('EUDR Satellite Due Diligence Packager', () => {
  // Sample valid polygon in Nyeri County, Central Kenya (-0.4200, 36.9500)
  const sampleNyeriPolygon: GeoCoordinate[] = [
    { lat: -0.4215, lon: 36.9512 },
    { lat: -0.4228, lon: 36.9525 },
    { lat: -0.4235, lon: 36.9508 },
    { lat: -0.4215, lon: 36.9512 }, // closed ring (first == last)
  ];

  const sampleKirinyagaPolygon: GeoCoordinate[] = [
    { lat: -0.501, lon: 37.281 },
    { lat: -0.503, lon: 37.284 },
    { lat: -0.504, lon: 37.279 },
    { lat: -0.501, lon: 37.281 },
  ];

  const mockCooperative: WetMillCooperativeInfo = {
    cooperativeId: 'coop-othaya-001',
    cooperativeName: 'Othaya Farmers Cooperative Society',
    wetMillId: 'mill-gatugi-01',
    wetMillName: 'Gatugi Wet Mill Station',
    registrationNumber: 'CS/1234/KE',
    country: 'KE',
    region: 'Nyeri County',
  };

  // ==========================================================================
  // 1. Polygon Ring Validation & Boundary Checks
  // ==========================================================================
  describe('Polygon Ring Validation (WGS84 & TRACES-NT Spec)', () => {
    it('accepts valid closed polygon and normalizes coordinates to 6 decimal places', () => {
      const highPrecisionPoints = [
        { lat: -0.42150012, lon: 36.95120098 },
        { lat: -0.42280055, lon: 36.95250044 },
        { lat: -0.42350088, lon: 36.95080022 },
        { lat: -0.42150012, lon: 36.95120098 },
      ];

      const validated = validateEudrPolygonRing(highPrecisionPoints);
      expect(validated).toHaveLength(4);
      expect(validated[0]).toEqual({ lat: -0.4215, lon: 36.951201 });
      expect(validated[1]).toEqual({ lat: -0.422801, lon: 36.9525 });
      expect(validated[2]).toEqual({ lat: -0.423501, lon: 36.9508 });
      expect(validated[3]).toEqual({ lat: -0.4215, lon: 36.951201 });
      // Closing point matches first exactly
      expect(validated[3]).toEqual(validated[0]);
    });

    it('accepts coordinate arrays in [lat, lon] tuple format', () => {
      const tupleCoords: [number, number][] = [
        [-0.4215, 36.9512],
        [-0.4228, 36.9525],
        [-0.4235, 36.9508],
        [-0.4215, 36.9512],
      ];

      const validated = validateEudrPolygonRing(tupleCoords);
      expect(validated).toHaveLength(4);
      expect(validated[0].lat).toBe(-0.4215);
      expect(validated[0].lon).toBe(36.9512);
    });

    it('rejects polygons with fewer than 4 coordinate vertices', () => {
      const triangleWithoutClosing = [
        { lat: -0.4215, lon: 36.9512 },
        { lat: -0.4228, lon: 36.9525 },
        { lat: -0.4235, lon: 36.9508 },
      ];

      expect(() => validateEudrPolygonRing(triangleWithoutClosing)).toThrow(InvalidGeometryError);
      expect(() => validateEudrPolygonRing(triangleWithoutClosing)).toThrow(/at least 4 vertices/);
    });

    it('rejects unclosed polygons where first vertex does not equal last vertex', () => {
      const openPolygon = [
        { lat: -0.4215, lon: 36.9512 },
        { lat: -0.4228, lon: 36.9525 },
        { lat: -0.4235, lon: 36.9508 },
        { lat: -0.4245, lon: 36.953 }, // not returning to start
      ];

      expect(() => validateEudrPolygonRing(openPolygon)).toThrow(InvalidGeometryError);
      expect(() => validateEudrPolygonRing(openPolygon)).toThrow(/closed ring/);
    });

    it('rejects polygons exceeding TRACES-NT statutory limit of 500 coordinates', () => {
      const oversizedPolygon: GeoCoordinate[] = [];
      const baseLat = -0.42;
      const baseLon = 36.95;

      for (let i = 0; i < 505; i++) {
        oversizedPolygon.push({ lat: baseLat + i * 0.00001, lon: baseLon + i * 0.00001 });
      }
      // Close it
      oversizedPolygon.push({ ...oversizedPolygon[0] });

      expect(() => validateEudrPolygonRing(oversizedPolygon)).toThrow(InvalidGeometryError);
      expect(() => validateEudrPolygonRing(oversizedPolygon)).toThrow(
        /exceeds TRACES-NT vertex limit/
      );
    });

    it('rejects coordinates with latitudes outside [-90, +90] or longitudes outside [-180, +180]', () => {
      const outOfBoundsLat = [
        { lat: 95.0, lon: 36.95 },
        { lat: -0.42, lon: 36.96 },
        { lat: -0.43, lon: 36.94 },
        { lat: 95.0, lon: 36.95 },
      ];
      expect(() => validateEudrPolygonRing(outOfBoundsLat)).toThrow(
        /outside valid WGS84 range \[-90, 90\]/
      );

      const outOfBoundsLon = [
        { lat: -0.42, lon: 185.0 },
        { lat: -0.42, lon: 36.96 },
        { lat: -0.43, lon: 36.94 },
        { lat: -0.42, lon: 185.0 },
      ];
      expect(() => validateEudrPolygonRing(outOfBoundsLon)).toThrow(
        /outside valid WGS84 range \[-180, 180\]/
      );
    });

    it('calculates polygon area in hectares correctly for typical smallholder farms', () => {
      // 0.001 deg lat is ~111m, 0.001 deg lon at equator is ~111m -> ~1.23 ha
      const squarePolygon: GeoCoordinate[] = [
        { lat: -0.42, lon: 36.95 },
        { lat: -0.42, lon: 36.951 },
        { lat: -0.421, lon: 36.951 },
        { lat: -0.421, lon: 36.95 },
        { lat: -0.42, lon: 36.95 },
      ];

      const areaHectares = calculatePolygonAreaHectares(squarePolygon);
      expect(areaHectares).toBeGreaterThan(1.0);
      expect(areaHectares).toBeLessThan(1.5);
    });
  });

  // ==========================================================================
  // 2. HS Commodity Code Mapping
  // ==========================================================================
  describe('HS Commodity Code Mapping (Regulation EU 2023/1115)', () => {
    it('maps Arabica coffee green beans to HS 0901.11.00', () => {
      const coffee = getHsCommodityCode('coffee_arabica');
      expect(coffee.hsCode).toBe('0901.11.00');
      expect(coffee.cleanCode).toBe('09011100');
      expect(coffee.commodityName).toContain('Coffee, not roasted');
    });

    it('maps Robusta coffee green beans to HS 0901.11.00', () => {
      const robusta = getHsCommodityCode('coffee_robusta');
      expect(robusta.hsCode).toBe('0901.11.00');
      expect(robusta.cleanCode).toBe('09011100');
    });

    it('maps Cocoa beans to HS 1801.00.00', () => {
      const cocoa = getHsCommodityCode('cocoa');
      expect(cocoa.hsCode).toBe('1801.00.00');
      expect(cocoa.cleanCode).toBe('18010000');
      expect(cocoa.commodityName).toContain('Cocoa beans');
    });

    it('supports custom HS code and overrides', () => {
      const custom = getHsCommodityCode('specialty', '0901.12.00', 'Decaf Green Coffee');
      expect(custom.hsCode).toBe('0901.12.00');
      expect(custom.cleanCode).toBe('09011200');
      expect(custom.commodityName).toBe('Decaf Green Coffee');
    });
  });

  // ==========================================================================
  // 3. Copernicus Sentinel-2 Satellite Audit Status Integration
  // ==========================================================================
  describe('Copernicus Sentinel-2 Satellite Audit Evaluation', () => {
    const basePlot: FarmPlotInput = {
      plotId: 'plot-nyeri-01',
      farmerAgroId: 'AGRO-KE-8891',
      country: 'KE',
      region: 'Nyeri',
      polygon: sampleNyeriPolygon,
    };

    it('verifies compliant plot with zero or minimal canopy loss (<=10%)', () => {
      const plotWithAudit: FarmPlotInput = {
        ...basePlot,
        satelliteAudit: {
          canopyLossPct: 1.25,
          sentinel2TileRef: 'T37MBV_20261101',
          auditTimestamp: '2026-11-10T12:00:00Z',
        },
      };

      const evaluation = evaluatePlotSatelliteCompliance(plotWithAudit);
      expect(evaluation.status).toBe('VERIFIED_COMPLIANT');
      expect(evaluation.canopyLossPct).toBe(1.25);
      expect(evaluation.sentinel2TileRef).toBe('T37MBV_20261101');
    });

    it('flags plot as NON_COMPLIANT when canopy loss > 10.0% statutory EUDR cutoff threshold', () => {
      const deforestedPlot: FarmPlotInput = {
        ...basePlot,
        satelliteAudit: {
          canopyLossPct: 18.5, // > 10%
          sentinel2TileRef: 'T37MBV_20261101',
        },
      };

      const evaluation = evaluatePlotSatelliteCompliance(deforestedPlot);
      expect(evaluation.status).toBe('NON_COMPLIANT');
      expect(evaluation.canopyLossPct).toBe(18.5);
      expect(evaluation.reason).toContain('exceeds statutory EUDR threshold of 10.0%');
    });

    it('evaluates multi-temporal baseline & current observation metrics via copernicusService', () => {
      const plotWithMultiTemporal: FarmPlotInput = {
        ...basePlot,
        satelliteAudit: {
          baselineObservation: {
            date: '2020-11-15T10:00:00Z',
            canopyCoverPct: 84.0,
            ndvi: 0.78,
          },
          currentObservation: {
            date: '2026-11-01T10:00:00Z',
            canopyCoverPct: 82.5, // 1.5% loss
            ndvi: 0.76,
          },
        },
      };

      const evaluation = evaluatePlotSatelliteCompliance(plotWithMultiTemporal);
      expect(evaluation.status).toBe('VERIFIED_COMPLIANT');
      expect(evaluation.canopyLossPct).toBe(1.5);
    });

    it('flags AUDIT_REQUIRED when NDVI suffers severe collapse despite borderline canopy loss', () => {
      const anomalousPlot: FarmPlotInput = {
        ...basePlot,
        satelliteAudit: {
          baselineObservation: {
            date: '2020-11-15T10:00:00Z',
            canopyCoverPct: 80.0,
            ndvi: 0.75,
          },
          currentObservation: {
            date: '2026-11-01T10:00:00Z',
            canopyCoverPct: 71.5, // 8.5% loss (<10%)
            ndvi: 0.45, // massive NDVI drop of -0.30
          },
        },
      };

      const evaluation = evaluatePlotSatelliteCompliance(anomalousPlot);
      expect(evaluation.status).toBe('AUDIT_REQUIRED');
      expect(evaluation.reason).toContain('Significant vegetative index degradation');
    });
  });

  // ==========================================================================
  // 4. Packaging Single & Multi-Plot Wet Mill Intake Deliveries
  // ==========================================================================
  describe('packageIntakeBatchForEudr', () => {
    it('packages a single-plot cherry intake delivery with exact net mass and satellite audit', () => {
      const singleTicket: IntakeTicketInput = {
        ticketId: 'TKT-2026-001',
        farmerAgroId: 'AGRO-KE-1001',
        memberNumber: 'MBR-001',
        farmerName: 'Wanjiku Kamau',
        grossWeightKg: 520.0,
        tareWeightKg: 20.0,
        netWeightKg: 500.0,
        commodity: 'coffee',
        variety: 'SL28',
      };

      const singlePlot: FarmPlotInput = {
        plotId: 'plot-nyeri-01',
        farmerAgroId: 'AGRO-KE-1001',
        farmerName: 'Wanjiku Kamau',
        country: 'KE',
        region: 'Nyeri',
        polygon: sampleNyeriPolygon,
        satelliteAudit: {
          canopyLossPct: 0.8,
          sentinel2TileRef: 'T37MBV_20261101',
        },
      };

      const params: EudrBatchPackagingParams = {
        operatorEori: 'KE1234567890123',
        cooperative: mockCooperative,
        commodityType: 'coffee_arabica',
        intakeTickets: [singleTicket],
        farmPlots: [singlePlot],
        ddsReference: 'EUDR-KE-EXP-2026-LOT01',
        auditTimestamp: '2026-11-10T14:30:00Z',
      };

      const result = packageIntakeBatchForEudr(params);

      expect(result.ddsReference).toBe('EUDR-KE-EXP-2026-LOT01');
      expect(result.operatorEori).toBe('KE1234567890123');
      expect(result.hsCommodityCode).toBe('0901.11.00');
      expect(result.totalNetMassKg).toBe(500.0);
      expect(result.overallComplianceStatus).toBe('VERIFIED_COMPLIANT');
      expect(result.eudrCutoffDate).toBe('2020-12-31');
      expect(result.productionPlaces).toHaveLength(1);

      const place = result.productionPlaces[0];
      expect(place.plotId).toBe('plot-nyeri-01');
      expect(place.farmerAgroId).toBe('AGRO-KE-1001');
      expect(place.contributedNetMassKg).toBe(500.0);
      expect(place.intakeTicketsCount).toBe(1);
      expect(place.deforestationFreeStatus).toBe('VERIFIED_COMPLIANT');
      expect(place.canopyLossPercent).toBe(0.8);
      expect(place.sentinel2TileRef).toBe('T37MBV_20261101');
      expect(place.areaHectares).toBeGreaterThan(0);
      expect(place.polygon).toHaveLength(4);

      // Verify cryptographic integrity hash is stamped
      expect(result.integrityHashSha256).toMatch(/^[a-f0-9]{64}$/);
      expect(verifyEudrDdsResultIntegrity(result)).toBe(true);
    });

    it('packages multi-plot wet mill deliveries and accurately aggregates net masses', () => {
      const tickets: IntakeTicketInput[] = [
        {
          ticketId: 'TKT-001',
          farmerAgroId: 'AGRO-KE-1001',
          netWeightKg: 350.25,
        },
        {
          ticketId: 'TKT-002',
          farmerAgroId: 'AGRO-KE-1001',
          netWeightKg: 149.75,
        },
        {
          ticketId: 'TKT-003',
          farmerAgroId: 'AGRO-KE-2002',
          netWeightKg: 750.5,
        },
      ];

      const plots: FarmPlotInput[] = [
        {
          plotId: 'plot-nyeri-01',
          farmerAgroId: 'AGRO-KE-1001',
          country: 'KE',
          region: 'Nyeri',
          polygon: sampleNyeriPolygon,
          satelliteAudit: { canopyLossPct: 0.5 },
        },
        {
          plotId: 'plot-kirinyaga-02',
          farmerAgroId: 'AGRO-KE-2002',
          country: 'KE',
          region: 'Kirinyaga',
          polygon: sampleKirinyagaPolygon,
          satelliteAudit: { canopyLossPct: 2.1 },
        },
      ];

      const params: EudrBatchPackagingParams = {
        operatorEori: 'KE9876543210000',
        cooperative: mockCooperative,
        commodityType: 'coffee_arabica',
        intakeTickets: tickets,
        farmPlots: plots,
      };

      const result = packageIntakeBatchForEudr(params);

      // Total mass = 350.25 + 149.75 + 750.50 = 1250.50 kg
      expect(result.totalNetMassKg).toBe(1250.5);
      expect(result.intakeTicketsSummary.totalTickets).toBe(3);
      expect(result.productionPlaces).toHaveLength(2);

      const place1 = result.productionPlaces.find((p) => p.plotId === 'plot-nyeri-01')!;
      expect(place1.contributedNetMassKg).toBe(500.0);
      expect(place1.intakeTicketsCount).toBe(2);

      const place2 = result.productionPlaces.find((p) => p.plotId === 'plot-kirinyaga-02')!;
      expect(place2.contributedNetMassKg).toBe(750.5);
      expect(place2.intakeTicketsCount).toBe(1);

      expect(result.overallComplianceStatus).toBe('VERIFIED_COMPLIANT');
    });

    it('marks batch as NON_COMPLIANT when any plot has canopy loss exceeding 10%', () => {
      const tickets: IntakeTicketInput[] = [
        { ticketId: 'TKT-001', farmerAgroId: 'AGRO-KE-GOOD', netWeightKg: 400.0 },
        { ticketId: 'TKT-002', farmerAgroId: 'AGRO-KE-BAD', netWeightKg: 600.0 },
      ];

      const plots: FarmPlotInput[] = [
        {
          plotId: 'plot-compliant',
          farmerAgroId: 'AGRO-KE-GOOD',
          country: 'KE',
          region: 'Nyeri',
          polygon: sampleNyeriPolygon,
          satelliteAudit: { canopyLossPct: 0.5 },
        },
        {
          plotId: 'plot-deforested',
          farmerAgroId: 'AGRO-KE-BAD',
          country: 'KE',
          region: 'Nyeri',
          polygon: sampleKirinyagaPolygon,
          satelliteAudit: { canopyLossPct: 15.4 }, // >10% deforested
        },
      ];

      const result = packageIntakeBatchForEudr({
        operatorEori: 'KE1234567890123',
        cooperative: mockCooperative,
        commodityType: 'coffee',
        intakeTickets: tickets,
        farmPlots: plots,
      });

      expect(result.overallComplianceStatus).toBe('NON_COMPLIANT');
      const badPlace = result.productionPlaces.find((p) => p.plotId === 'plot-deforested')!;
      expect(badPlace.deforestationFreeStatus).toBe('NON_COMPLIANT');
      expect(badPlace.canopyLossPercent).toBe(15.4);
    });

    it('enforces strict plot matching by rejecting unmapped intake tickets', () => {
      const unmappedTicket: IntakeTicketInput = {
        ticketId: 'TKT-GHOST-099',
        farmerAgroId: 'AGRO-UNREGISTERED-999',
        netWeightKg: 200.0,
      };

      const validPlot: FarmPlotInput = {
        plotId: 'plot-nyeri-01',
        farmerAgroId: 'AGRO-KE-1001',
        country: 'KE',
        region: 'Nyeri',
        polygon: sampleNyeriPolygon,
      };

      expect(() =>
        packageIntakeBatchForEudr({
          operatorEori: 'KE1234567890123',
          cooperative: mockCooperative,
          commodityType: 'coffee',
          intakeTickets: [unmappedTicket],
          farmPlots: [validPlot],
          strictPlotMatching: true,
        })
      ).toThrow(/cannot be mapped to any registered farm plot polygon/);
    });

    it('rejects packaging when operator EORI is missing or invalid', () => {
      expect(() =>
        packageIntakeBatchForEudr({
          operatorEori: '',
          cooperative: mockCooperative,
          commodityType: 'coffee',
          intakeTickets: [{ ticketId: 'T1', farmerAgroId: 'A1', netWeightKg: 100 }],
          farmPlots: [
            {
              plotId: 'P1',
              farmerAgroId: 'A1',
              country: 'KE',
              region: 'Nyeri',
              polygon: sampleNyeriPolygon,
            },
          ],
        })
      ).toThrow(/Operator EORI is required/);
    });

    it('computes net weight from gross and tare when netWeightKg is omitted or zero', () => {
      const tickets: IntakeTicketInput[] = [
        {
          ticketId: 'TKT-AUTO-NET',
          farmerAgroId: 'AGRO-KE-1001',
          grossWeightKg: 350.0,
          tareWeightKg: 15.0,
          netWeightKg: 0, // should fallback to 350 - 15 = 335
        },
      ];

      const plots: FarmPlotInput[] = [
        {
          plotId: 'plot-01',
          farmerAgroId: 'AGRO-KE-1001',
          country: 'KE',
          region: 'Nyeri',
          polygon: sampleNyeriPolygon,
        },
      ];

      const result = packageIntakeBatchForEudr({
        operatorEori: 'KE1234567890123',
        cooperative: mockCooperative,
        commodityType: 'coffee',
        intakeTickets: tickets,
        farmPlots: plots,
      });

      expect(result.totalNetMassKg).toBe(335.0);
    });
  });

  // ==========================================================================
  // 5. TRACES-NT XML Packet File Generation & Schema Compliance
  // ==========================================================================
  describe('TRACES-NT XML Generation & Escaping', () => {
    it('generates canonical TRACES-NT XML packet with schema version headers and valid tags', () => {
      const params: EudrBatchPackagingParams = {
        operatorEori: 'KE1234567890123',
        cooperative: mockCooperative,
        commodityType: 'coffee_arabica',
        ddsReference: 'EUDR-KE-EXP-2026-LOT01',
        intakeTickets: [
          {
            ticketId: 'TKT-01',
            farmerAgroId: 'AGRO-01',
            netWeightKg: 1850.5,
          },
        ],
        farmPlots: [
          {
            plotId: 'plot-nyeri-01',
            farmerAgroId: 'AGRO-01',
            country: 'KE',
            region: 'Nyeri County',
            polygon: sampleNyeriPolygon,
            satelliteAudit: {
              canopyLossPct: 0.45,
              sentinel2TileRef: 'T37MBV_20261101',
              auditTimestamp: '2026-11-10T12:00:00Z',
            },
          },
        ],
      };

      const result = packageIntakeBatchForEudr(params);
      const packetFile = generateTracesNtPacketFile(result);

      expect(packetFile.filename).toBe('TRACES_NT_EUDR-KE-EXP-2026-LOT01.xml');
      expect(packetFile.ddsReference).toBe('EUDR-KE-EXP-2026-LOT01');
      expect(packetFile.checksumSha256).toMatch(/^[a-f0-9]{64}$/);

      const xml = packetFile.xmlString;
      expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
      expect(xml).toContain('<TracesDDS xmlns="http://ec.europa.eu/tracesnt/eudr/v1">');
      expect(xml).toContain('<ReferenceNumber>EUDR-KE-EXP-2026-LOT01</ReferenceNumber>');
      expect(xml).toContain('<OperatorEORI>KE1234567890123</OperatorEORI>');
      expect(xml).toContain('<CommodityCode>09011100</CommodityCode>');
      expect(xml).toContain('<NetMassKg>1850.50</NetMassKg>');
      expect(xml).toContain('<ProductionPlaces>');
      expect(xml).toContain('<PlotId>plot-nyeri-01</PlotId>');
      expect(xml).toContain('<Country>KE</Country>');
      expect(xml).toContain('<Region>Nyeri County</Region>');
      expect(xml).toContain(
        '<DeforestationFreeStatus>VERIFIED_COMPLIANT</DeforestationFreeStatus>'
      );
      expect(xml).toContain(
        '<CutOffDateCompliance>POST_2020_ZERO_DEFORESTATION_CONFIRMED</CutOffDateCompliance>'
      );
      expect(xml).toContain('<CanopyLossPercent>0.45</CanopyLossPercent>');
      expect(xml).toContain('<Sentinel2TileRef>T37MBV_20261101</Sentinel2TileRef>');
      expect(xml).toContain(
        '<SatelliteAuditTimestamp>2026-11-10T12:00:00Z</SatelliteAuditTimestamp>'
      );
      expect(xml).toContain('<Point><Lat>-0.421500</Lat><Lon>36.951200</Lon></Point>');
    });

    it('escapes reserved XML characters to prevent XML injection in references and names', () => {
      const params: EudrBatchPackagingParams = {
        operatorEori: 'KE-EXP & Partners <"Registered">',
        cooperative: mockCooperative,
        commodityType: 'coffee',
        customCommodityName: "Arabica 'Specialty' & Robusta",
        ddsReference: 'LOT<2026>&"SPECIAL"',
        intakeTickets: [
          {
            ticketId: 'TKT-01',
            farmerAgroId: 'AGRO-01',
            netWeightKg: 100.0,
          },
        ],
        farmPlots: [
          {
            plotId: 'plot<01>&test',
            farmerAgroId: 'AGRO-01',
            country: 'KE',
            region: 'Central & Eastern',
            polygon: sampleNyeriPolygon,
          },
        ],
      };

      const result = packageIntakeBatchForEudr(params);
      const packet = generateTracesNtPacketFile(result);
      const xml = packet.xmlString;

      expect(xml).toContain('&amp; Partners &lt;&quot;Registered&quot;&gt;');
      expect(xml).toContain('Arabica &apos;Specialty&apos; &amp; Robusta');
      expect(xml).toContain('LOT&lt;2026&gt;&amp;&quot;SPECIAL&quot;');
      expect(xml).toContain('plot&lt;01&gt;&amp;test');
      expect(xml).toContain('Central &amp; Eastern');
    });
  });

  // ==========================================================================
  // 6. Cryptographic Integrity Hash & Verification
  // ==========================================================================
  describe('Cryptographic Integrity Verification', () => {
    it('verifies untampered TRACES-NT XML packet integrity', () => {
      const result = packageIntakeBatchForEudr({
        operatorEori: 'KE1234567890123',
        cooperative: mockCooperative,
        commodityType: 'coffee_arabica',
        intakeTickets: [{ ticketId: 'T1', farmerAgroId: 'A1', netWeightKg: 250 }],
        farmPlots: [
          {
            plotId: 'P1',
            farmerAgroId: 'A1',
            country: 'KE',
            region: 'Nyeri',
            polygon: sampleNyeriPolygon,
          },
        ],
      });

      const packet = generateTracesNtPacketFile(result);

      // Positive verification
      const isValid = validateEudrPacketIntegrity(packet.xmlString, packet.checksumSha256);
      expect(isValid).toBe(true);

      // Tampered XML detection
      const tamperedXml = packet.xmlString.replace('250.00', '9999.00');
      const isTamperedValid = validateEudrPacketIntegrity(tamperedXml, packet.checksumSha256);
      expect(isTamperedValid).toBe(false);

      // Corrupted checksum detection
      const firstChar = packet.checksumSha256[0];
      const corruptedChar = firstChar === 'a' ? 'b' : 'a';
      const corruptedChecksum = corruptedChar + packet.checksumSha256.slice(1);
      expect(validateEudrPacketIntegrity(packet.xmlString, corruptedChecksum)).toBe(false);
    });

    it('verifies that altering result data invalidates the batch integrity hash', () => {
      const result = packageIntakeBatchForEudr({
        operatorEori: 'KE1234567890123',
        cooperative: mockCooperative,
        commodityType: 'coffee',
        intakeTickets: [{ ticketId: 'T1', farmerAgroId: 'A1', netWeightKg: 100 }],
        farmPlots: [
          {
            plotId: 'P1',
            farmerAgroId: 'A1',
            country: 'KE',
            region: 'Nyeri',
            polygon: sampleNyeriPolygon,
          },
        ],
      });

      expect(verifyEudrDdsResultIntegrity(result)).toBe(true);

      // Maliciously tamper with mass without updating hash
      const tamperedResult = {
        ...result,
        totalNetMassKg: 999999,
      };
      expect(verifyEudrDdsResultIntegrity(tamperedResult)).toBe(false);
    });
  });

  // ==========================================================================
  // 7. useEnterpriseStore Interoperability Adapter
  // ==========================================================================
  describe('createIntakeTicketsFromDeliveries (Store Interoperability)', () => {
    it('adapts enterprise delivery records into compliant intake ticket inputs', () => {
      const mockDeliveries = [
        {
          id: 'del-001',
          memberNumber: 'MBR-901',
          farmerName: 'John Mwangi',
          grossWeightKg: 120.0,
          tareWeightKg: 5.0,
          netWeightKg: 115.0,
          receiptChecksum: 'sha256-abc',
          commodity: 'coffee',
          variety: 'Ruiru 11',
          factoryId: 'factory-gatugi',
        },
      ];

      const tickets = createIntakeTicketsFromDeliveries(mockDeliveries);

      expect(tickets).toHaveLength(1);
      expect(tickets[0].ticketId).toBe('del-001');
      expect(tickets[0].farmerAgroId).toBe('MBR-901');
      expect(tickets[0].netWeightKg).toBe(115.0);
      expect(tickets[0].grossWeightKg).toBe(120.0);
      expect(tickets[0].tareWeightKg).toBe(5.0);
      expect(tickets[0].receiptChecksum).toBe('sha256-abc');
      expect(tickets[0].variety).toBe('Ruiru 11');
    });
  });
});
