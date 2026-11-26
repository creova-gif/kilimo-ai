/**
 * Kilimo AI — Enterprise Web SaaS Test Suite
 *
 * Verifies:
 *   1. Multi-tenant organization switching & scoped state updates
 *   2. EUDR Due Diligence Statement (JSON/XML) schema conformance to Regulation (EU) 2023/1115
 *   3. 1-Click M-Pesa B2C batch disbursement execution & idempotency ledger
 *   4. Factory Floor Delivery CSV export RFC 4180 compliance
 */

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import {
  useEnterpriseStore,
  escapeCsvField,
  EudrDiligenceStatement,
} from '../store/useEnterpriseStore';

describe('Kilimo Enterprise Web SaaS — Multi-Tenant & Compliance Engine', () => {
  beforeEach(() => {
    useEnterpriseStore.getState().resetToDefaults();
  });

  // =========================================================================
  // 1. Multi-tenant Organization Switching & State Updates
  // =========================================================================
  describe('Multi-Tenant Organization Switching', () => {
    test('switches active organization and updates factory association', () => {
      const store = useEnterpriseStore.getState();

      // Initially active on Othaya Coop
      expect(store.activeOrgId).toBe('org-coop-01');
      expect(store.activeFactoryId).toBe('org-mill-01');

      // Switch to Dormans Exporter
      store.setActiveOrg('org-exp-01');
      expect(useEnterpriseStore.getState().activeOrgId).toBe('org-exp-01');

      // Switch to Kagumoini Coop (org-coop-02)
      store.setActiveOrg('org-coop-02');
      expect(useEnterpriseStore.getState().activeOrgId).toBe('org-coop-02');

      // Switch directly to Gatugi Wet Mill station (org-mill-01)
      store.setActiveOrg('org-mill-01');
      expect(useEnterpriseStore.getState().activeOrgId).toBe('org-mill-01');
      expect(useEnterpriseStore.getState().activeFactoryId).toBe('org-mill-01');
    });

    test('switches enterprise staff roles with persistence', () => {
      const store = useEnterpriseStore.getState();
      expect(store.activeRole).toBe('clerk');

      store.setActiveRole('treasurer');
      expect(useEnterpriseStore.getState().activeRole).toBe('treasurer');

      store.setActiveRole('exporter_staff');
      expect(useEnterpriseStore.getState().activeRole).toBe('exporter_staff');

      store.setActiveRole('board_member');
      expect(useEnterpriseStore.getState().activeRole).toBe('board_member');

      store.setActiveRole('admin');
      expect(useEnterpriseStore.getState().activeRole).toBe('admin');
    });

    test('scoped calculations reflect tenant-specific aggregates', () => {
      const store = useEnterpriseStore.getState();

      // Othaya Coop (has 3 seed deliveries)
      const othayaSummary = store.getCoopSummary('org-coop-01');
      expect(othayaSummary.totalDeliveriesCount).toBe(3);
      expect(othayaSummary.totalCherryKg).toBe(259);
      expect(othayaSummary.totalAdvanceLiabilityKes).toBe(26565);

      // Kagumoini Coop (has 0 deliveries initially)
      const kagumoSummary = store.getCoopSummary('org-coop-02');
      expect(kagumoSummary.totalDeliveriesCount).toBe(0);
      expect(kagumoSummary.totalCherryKg).toBe(0);
      expect(kagumoSummary.totalAdvanceLiabilityKes).toBe(0);
      expect(kagumoSummary.estimatedParchmentKg).toBe(0);

      // Record a delivery for Kagumoini
      store.setActiveOrg('org-coop-02');
      store.recordDelivery({
        memberNumber: 'KAG-501',
        farmerName: 'Eunice Wangari',
        farmerPhone: '+254 711 223 344',
        variety: 'Ruiru 11',
        grade: 'grade_1_cherry',
        grossWeightKg: 82.0,
        tareWeightKg: 2.0,
        unitPriceAdvanceKes: 110.0,
      });

      const updatedKagumoSummary = useEnterpriseStore.getState().getCoopSummary('org-coop-02');
      expect(updatedKagumoSummary.totalDeliveriesCount).toBe(1);
      expect(updatedKagumoSummary.totalCherryKg).toBe(80.0);
      expect(updatedKagumoSummary.totalAdvanceLiabilityKes).toBe(8800.0);
    });
  });

  // =========================================================================
  // 2. EUDR Due Diligence Statement Generation & Validation (EU 2023/1115)
  // =========================================================================
  describe('EUDR Due Diligence Statement (Regulation (EU) 2023/1115)', () => {
    test('generates valid EUDR JSON matching mandatory EU 2023/1115 schema requirements', () => {
      const store = useEnterpriseStore.getState();
      const lot = store.lots[0];

      const statement: EudrDiligenceStatement = store.generateEudrDiligenceStatement(lot.id);

      // 1. Reference & Regulation Identifier
      expect(statement.statementReference).toBe(`EUDR-DDS-${lot.lotNumber}`);
      expect(statement.regulation).toBe('Regulation (EU) 2023/1115 (EUDR)');

      // 2. Operator Details
      expect(statement.operator).toBeDefined();
      expect(statement.operator.name).toBe('Dormans Coffee Exporters Ltd');
      expect(statement.operator.code).toBe('EXP-DORMANS');
      expect(statement.operator.country).toBe('KE');
      expect(statement.operator.region).toBe('Nairobi / Central Kenya');
      expect(statement.operator.eoriOrRegistrationNumber).toBe('KE-EXP-EXP-DORMANS');
      expect(statement.operator.activityType).toBe('operator');

      // 3. Commodity Details & HS Code
      expect(statement.commodity).toBeDefined();
      expect(statement.commodity.hsCode).toBe('0901 11 00'); // Mandatory HS code for green Arabica coffee
      expect(statement.commodity.species).toBe('Coffea arabica');
      expect(statement.commodity.grade).toBe('AA');
      expect(statement.commodity.netMassKg).toBe(1800);
      expect(statement.commodity.bagCount).toBe(30);
      expect(statement.commodity.cherryEquivalentKg).toBe(9900);
      expect(statement.commodity.unitOfMeasurement).toBe('kg');

      // 4. Geolocation & Polygon Coordinates
      expect(statement.geolocation).toBeDefined();
      expect(statement.geolocation.polygonId).toBe('KE-NYE-GAT-092');
      expect(statement.geolocation.countryOfProduction).toBe('KE');
      expect(statement.geolocation.centroidLatitude).toBe(-0.5528);
      expect(statement.geolocation.centroidLongitude).toBe(36.9453);
      expect(statement.geolocation.geoType).toBe('Polygon');
      expect(Array.isArray(statement.geolocation.polygonCoordinates)).toBe(true);
      expect(statement.geolocation.polygonCoordinates.length).toBeGreaterThanOrEqual(4);

      // Polygon perimeter vertices sanity check
      statement.geolocation.polygonCoordinates.forEach(([lat, lng]) => {
        expect(typeof lat).toBe('number');
        expect(typeof lng).toBe('number');
        expect(lat).toBeLessThan(0); // Central Kenya is slightly south of equator
        expect(lng).toBeGreaterThan(35); // Longitude ~36-37 E
      });

      // 5. Zero Deforestation Post Dec 31, 2020 Cut-off Date
      expect(statement.deforestationCompliance).toBeDefined();
      expect(statement.deforestationCompliance.zeroDeforestationCutoffDate).toBe('2020-12-31');
      expect(statement.deforestationCompliance.verifiedDeforestationFree).toBe(true);
      expect(statement.deforestationCompliance.assessmentAuthority).toContain(
        'Kenya Forestry Service'
      );
      expect(statement.deforestationCompliance.satelliteSensorsUsed).toContain('Sentinel-2 MSI');
      expect(statement.deforestationCompliance.canopyLossDetectedPost2020).toBe(false);

      // 6. Legality Compliance (Land rights, labor, environment)
      expect(statement.legalityCompliance.landUseRightsCompliant).toBe(true);
      expect(statement.legalityCompliance.environmentalLegislationCompliant).toBe(true);
      expect(statement.legalityCompliance.laborRightsCompliant).toBe(true);
      expect(statement.legalityCompliance.taxAndCustomsCompliant).toBe(true);

      // 7. Cryptographic origin proof & checksum
      expect(statement.cryptographicOriginProof.checksum).toBe(lot.certificateOfOriginChecksum);
      expect(statement.cryptographicOriginProof.algorithm).toBe('SHA-256');
      expect(statement.cryptographicOriginProof.status).toBe('verified');

      // 8. Declaration & Issue timestamp
      expect(statement.declaration).toContain('Regulation (EU) 2023/1115');
      expect(new Date(statement.issuedAt).getTime()).not.toBeNaN();
    });

    test('generates valid EUDR Traces-NT compliant XML export', () => {
      const store = useEnterpriseStore.getState();
      const lot = store.lots[0];

      const xml = store.generateEudrDiligenceXml(lot.id);

      expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
      expect(xml).toContain('<DueDiligenceStatement xmlns="urn:eu:eudr:dds:v1"');
      expect(xml).toContain(`reference="EUDR-DDS-${lot.lotNumber}"`);
      expect(xml).toContain('<HSCode>0901 11 00</HSCode>');
      expect(xml).toContain('<Species>Coffea arabica</Species>');
      expect(xml).toContain(
        '<ZeroDeforestationCutoffDate>2020-12-31</ZeroDeforestationCutoffDate>'
      );
      expect(xml).toContain('<VerifiedDeforestationFree>true</VerifiedDeforestationFree>');
      expect(xml).toContain('<PerimeterCoordinates>');
      expect(xml).toContain('<Point latitude=');
      expect(xml).toContain(`<Checksum>${lot.certificateOfOriginChecksum}</Checksum>`);
      expect(xml).toContain('</DueDiligenceStatement>');
    });

    test('auto-synthesizes polygon perimeter ring when lot is created with centroid only', () => {
      const store = useEnterpriseStore.getState();

      const newLot = store.createLot({
        lotNumber: 'LOT-2026-TEST-CENTROID-01',
        exporterOrgId: 'org-exp-01',
        coopOrgId: 'org-coop-01',
        wetMillId: 'org-mill-01',
        coopName: 'Othaya Farmers Cooperative Society',
        wetMillName: 'Gatugi Wet Mill Station',
        commodity: 'coffee',
        grade: 'AA',
        variety: 'SL28',
        bagCount: 10,
        netParchmentWeightKg: 600,
        moisturePct: 10.9,
        status: 'ready_for_export',
        eudrLocation: {
          polygonId: 'KE-NYE-TEST-001',
          centroidLatitude: -0.551,
          centroidLongitude: 36.94,
          verifiedDeforestationFree: true,
          assessmentDate: '2026-05-01',
          assessmentAuthority: 'Kenya Forestry Service / EUDR Registry',
        },
      });

      const dds = store.generateEudrDiligenceStatement(newLot.id);
      expect(dds.geolocation.polygonCoordinates.length).toBeGreaterThanOrEqual(4);
      expect(dds.geolocation.polygonCoordinates[0][0]).toBeCloseTo(-0.551, 2);
      expect(dds.geolocation.polygonCoordinates[0][1]).toBeCloseTo(36.94, 2);
    });
  });

  // =========================================================================
  // 3. Payout Batch Instruction Recording & Idempotency
  // =========================================================================
  describe('Payout Batch Instruction Recording', () => {
    test('records a pending payout batch — never marks disbursed without a provider', () => {
      const store = useEnterpriseStore.getState();
      const initialBatchCount = store.payoutBatches.length;

      const record = store.executeBatchPayout('org-coop-01');

      // Verify batch format: PAYOUT-YYYYMMDD-XXXX (no M-Pesa claim)
      const batchCodeRegex = /^PAYOUT-\d{8}-[0-9A-F]{4}$/;
      expect(record.batchCode).toMatch(batchCodeRegex);

      expect(record.organizationId).toBe('org-coop-01');
      expect(record.totalKes).toBe(26565.0);
      expect(record.recipientCount).toBe(3);
      // Honest contract: a local instruction record is 'pending' until a
      // real provider dispatch marks it 'disbursed'.
      expect(record.status).toBe('pending');
      expect(record.disbursedAt).toBeUndefined();
      expect(record.idempotencyHash.length).toBeGreaterThan(6);

      // Verify store payout batches ledger was updated
      const updatedBatches = useEnterpriseStore.getState().payoutBatches;
      expect(updatedBatches.length).toBe(initialBatchCount + 1);
      expect(updatedBatches[0].id).toBe(record.id);
    });

    test('guarantees idempotency when called repeatedly with custom idempotency key', () => {
      const store = useEnterpriseStore.getState();
      const idempotencyKey = 'IDEM-KEY-2026-TEST-7788';

      // First execution
      const firstRecord = store.executeBatchPayout('org-coop-01', idempotencyKey);
      expect(firstRecord.idempotencyHash).toBe(idempotencyKey);
      const batchCountAfterFirst = useEnterpriseStore.getState().payoutBatches.length;

      // Second duplicate execution (e.g. rapid network double-tap or webhook retry)
      const duplicateRecord = store.executeBatchPayout('org-coop-01', idempotencyKey);

      // Must return identical record without appending a duplicate ledger entry
      expect(duplicateRecord.id).toBe(firstRecord.id);
      expect(duplicateRecord.batchCode).toBe(firstRecord.batchCode);
      expect(duplicateRecord.idempotencyHash).toBe(firstRecord.idempotencyHash);
      expect(useEnterpriseStore.getState().payoutBatches.length).toBe(batchCountAfterFirst);
    });

    test('handles zero liability gracefully', () => {
      const store = useEnterpriseStore.getState();
      // Kagumoini has 0 deliveries initially
      const record = store.executeBatchPayout('org-coop-02');
      expect(record.totalKes).toBe(0);
      expect(record.recipientCount).toBe(0);
      expect(record.status).toBe('pending');
    });
  });

  // =========================================================================
  // 4. Delivery CSV Export (RFC 4180 Compliance)
  // =========================================================================
  describe('Delivery CSV Export RFC 4180 Compliance', () => {
    test('escapeCsvField properly escapes commas, double quotes, and line breaks', () => {
      // Normal string
      expect(escapeCsvField('Wanjiku Mwangi')).toBe('Wanjiku Mwangi');
      expect(escapeCsvField(120.5)).toBe('120.5');

      // Value with comma
      expect(escapeCsvField('Nyeri, Kenya')).toBe('"Nyeri, Kenya"');

      // Value with double quotes
      expect(escapeCsvField('Maina "Senior" Ndung\'u')).toBe('"Maina ""Senior"" Ndung\'u"');

      // Value with newline
      expect(escapeCsvField('Line 1\nLine 2')).toBe('"Line 1\nLine 2"');

      // Empty / null / undefined
      expect(escapeCsvField(null)).toBe('');
      expect(escapeCsvField(undefined)).toBe('');
      expect(escapeCsvField('')).toBe('');
    });

    test('exports complete deliveries CSV with valid RFC 4180 headers and CRLF line breaks', () => {
      const store = useEnterpriseStore.getState();
      const csv = store.exportDeliveriesCsv('org-coop-01');

      // Must use CRLF (\r\n) line endings as per RFC 4180 section 2.1
      expect(csv).toContain('\r\n');
      const lines = csv.split('\r\n');

      // Header row
      const expectedHeaders = [
        'id',
        'memberNumber',
        'farmerName',
        'farmerPhone',
        'variety',
        'grade',
        'grossWeightKg',
        'tareWeightKg',
        'netWeightKg',
        'unitPriceAdvanceKes',
        'totalAdvanceKes',
        'receiptChecksum',
        'syncStatus',
        'createdAt',
      ];
      expect(lines[0]).toBe(expectedHeaders.join(','));

      // Data rows count = 3 seed deliveries
      expect(lines.length).toBe(4);

      // Check content of first row
      const row1 = lines[1].split(',');
      expect(row1[0]).toBe('del-seed-01');
      expect(row1[1]).toBe('MBR-1042');
      expect(row1[2]).toBe('Wanjiku Mwangi');
      expect(row1[6]).toBe('85.50');
      expect(row1[7]).toBe('1.50');
      expect(row1[8]).toBe('84.00');
    });

    test('escapes complex farmer names containing quotes and commas without breaking CSV structure', () => {
      const store = useEnterpriseStore.getState();

      store.recordDelivery({
        memberNumber: 'MBR-9999',
        farmerName: 'John "Big Coffee" Mwangi, Jr.',
        farmerPhone: '+254 700 000 000',
        variety: 'SL28, SL34 & Ruiru 11',
        grade: 'grade_1_cherry',
        grossWeightKg: 100.0,
        tareWeightKg: 2.0,
      });

      const csv = store.exportDeliveriesCsv('org-coop-01');
      expect(csv).toContain('"John ""Big Coffee"" Mwangi, Jr."');
      expect(csv).toContain('"SL28, SL34 & Ruiru 11"');
    });
  });

  // =========================================================================
  // 5. Agronomy Telemetry, Disease Surveillance & Bulk Procurement Tender Engine
  // =========================================================================
  describe('Agronomy Telemetry, Disease Surveillance & Bulk Procurement', () => {
    test('initializes with seed soil telemetry and calculates acidic plots requiring lime', () => {
      const store = useEnterpriseStore.getState();
      const telemetry = store.soilTelemetry;
      expect(telemetry.length).toBeGreaterThanOrEqual(4);

      // Verify acidic plots (pH < 5.3) trigger liming status
      const acidicPlots = telemetry.filter((t) => t.soilPh < 5.3);
      expect(acidicPlots.length).toBeGreaterThan(0);
      acidicPlots.forEach((plot) => {
        expect(['acidic_urgent', 'nutrient_deficient']).toContain(plot.status);
      });

      // Verify adding a new telemetry entry
      store.addSoilTelemetry({
        id: 'soil-tel-99',
        memberNumber: 'MBR-2099',
        farmerName: 'Grace Njeri',
        coopOrgId: 'org-coop-01',
        factoryId: 'org-mill-01',
        acreage: 2.0,
        hectares: 0.81,
        crop: 'coffee',
        soilPh: 4.6,
        nitrogenPpm: 15,
        phosphorusPpm: 10,
        potassiumPpm: 90,
        organicMatterPct: 2.2,
        lastTestedDate: '2026-11-10',
        status: 'acidic_urgent',
      });

      const updated = useEnterpriseStore.getState().soilTelemetry;
      const added = updated.find((t) => t.memberNumber === 'MBR-2099');
      expect(added).toBeDefined();
      expect(added?.soilPh).toBe(4.6);
      expect(added?.status).toBe('acidic_urgent');
    });

    test('manages disease outbreak incidents and containment tracking with Pre-Harvest Intervals', () => {
      const store = useEnterpriseStore.getState();
      const initialIncidents = store.diseaseIncidents;
      expect(initialIncidents.length).toBeGreaterThanOrEqual(3);

      const activeIncidents = initialIncidents.filter((i) => i.status === 'active');
      expect(activeIncidents.length).toBeGreaterThan(0);

      // Verify Pre-Harvest Interval (PHI) compliance tracking
      const cbdIncident = initialIncidents.find((i) =>
        i.diseaseName.includes('Coffee Berry Disease')
      );
      expect(cbdIncident).toBeDefined();
      expect(cbdIncident?.preHarvestIntervalDays).toBe(14);
      expect(cbdIncident?.chemicalTreatmentProtocol).toContain('Copper Oxychloride');

      // Record a new disease incident
      store.recordDiseaseIncident({
        id: 'inc-test-01',
        coopOrgId: 'org-coop-01',
        factoryId: 'org-mill-01',
        diseaseId: 'BACTERIAL_BLIGHT',
        diseaseName: 'Coffee Bacterial Blight',
        scientificName: 'Pseudomonas syringae pv. garcae',
        crop: 'coffee',
        severity: 'HIGH',
        status: 'active',
        geoClusterZone: 'Tetu West Ridge',
        latitude: -0.56,
        longitude: 36.94,
        affectedAcreage: 8.5,
        affectedFarmsCount: 6,
        firstReportedDate: '2026-11-01',
        lastInspectionDate: '2026-11-08',
        chemicalTreatmentProtocol: 'Copper Oxychloride 50% WP (14d withholding)',
        organicCulturalControl: 'Sterilize pruning tools',
        preHarvestIntervalDays: 14,
        harvestWithholdingUntil: '2026-11-22',
        containmentProtocol: 'Quarantine infected block',
      });

      const withNew = useEnterpriseStore.getState().diseaseIncidents;
      const newlyAdded = withNew.find((i) => i.diseaseName.includes('Bacterial Blight'));
      expect(newlyAdded).toBeDefined();
      expect(newlyAdded?.status).toBe('active');
      expect(newlyAdded?.affectedAcreage).toBe(8.5);

      // Resolve incident
      if (newlyAdded) {
        store.resolveDiseaseIncident(newlyAdded.id);
        const resolved = useEnterpriseStore
          .getState()
          .diseaseIncidents.find((i) => i.id === newlyAdded.id);
        expect(resolved?.status).toBe('resolved');
      }
    });

    test('generates bulk cooperative fertilizer tender with wholesale savings and 80% SACCO credit advance', () => {
      const store = useEnterpriseStore.getState();
      const tender = store.generateBulkFertilizerTender('org-coop-01');

      expect(tender.coopOrgId).toBe('org-coop-01');
      expect(tender.tenderId).toMatch(/^TND-/);
      expect(tender.items.length).toBe(4);

      // 4 blended inputs: DAP, CAN, CaCO3 Lime, NPK 17:17:17
      const itemTypes = tender.items.map((it) => it.type);
      expect(itemTypes).toContain('DAP');
      expect(itemTypes).toContain('CAN');
      expect(itemTypes).toContain('AGRICULTURAL_LIME');
      expect(itemTypes).toContain('NPK_17_17_17');

      // Check positive quantities
      expect(tender.total50kgBags).toBeGreaterThan(0);

      // Wholesale pricing must yield real savings over retail
      expect(tender.totalWholesaleCostKes).toBeLessThan(tender.totalRetailCostKes);
      expect(tender.totalEstimatedSavingsKes).toBe(
        tender.totalRetailCostKes - tender.totalWholesaleCostKes
      );
      expect(tender.totalEstimatedSavingsKes).toBeGreaterThan(0);

      // SACCO 80% Checkoff advance facility contract
      const expectedSaccoAdvance = Math.round(tender.totalWholesaleCostKes * 0.8);
      expect(tender.saccoCreditAdvanceRequiredKes).toBe(expectedSaccoAdvance);

      // Per-item cost consistency
      tender.items.forEach((item) => {
        expect(item.totalWholesaleCostKes).toBe(item.bagCount50kg * item.wholesalePricePerBagKes);
        expect(item.totalRetailCostKes).toBe(item.bagCount50kg * item.retailMarketPricePerBagKes);
        expect(item.totalSavingsKes).toBe(item.totalRetailCostKes - item.totalWholesaleCostKes);
        expect(item.wholesalePricePerBagKes).toBeLessThan(item.retailMarketPricePerBagKes);
      });
    });
  });
});
