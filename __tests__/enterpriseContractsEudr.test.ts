/**
 * Kilimo AI — Enterprise Forward Offtake Escrow & TRACES-NT XML Test Suite
 *
 * Verifies:
 *   1. Non-custodial escrow machine state transitions & bank instruction generation via enterprise store.
 *   2. EUDR TRACES-NT XML dossier generation from sourced lots conforming to EU DG SANTE specifications.
 */

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import {
  useEnterpriseStore,
  EscrowContract as _EscrowContract,
  InvalidStateTransitionError,
  validatePlotPolygon as _validatePlotPolygon,
  InvalidGeometryError as _InvalidGeometryError,
} from '../store/useEnterpriseStore';

describe('Kilimo Enterprise SaaS — Escrow Pipeline & TRACES-NT Workbench', () => {
  beforeEach(() => {
    useEnterpriseStore.getState().resetToDefaults();
  });

  // =========================================================================
  // 1. Escrow Pipeline State Transitions & Bank Settlement Payloads
  // =========================================================================
  describe('Forward Offtake Escrow Pipeline FSM', () => {
    test('initializes with seed forward harvest contracts across partner banks', () => {
      const contracts = useEnterpriseStore.getState().escrowContracts;
      expect(contracts.length).toBeGreaterThanOrEqual(3);

      const funded = contracts.find((c) => c.contract_id === 'escrow_cff_2026_091');
      expect(funded).toBeDefined();
      expect(funded?.state).toBe('FUNDED');
      expect(funded?.bank_partner).toBe('STANBIC_TZ');
      expect(funded?.bank_reference).toBe('STANBIC_DEP_99214');
      expect(funded?.total_amount_tzs).toBe(144_000_000);

      const draft = contracts.find((c) => c.contract_id === 'escrow_cff_2026_092');
      expect(draft).toBeDefined();
      expect(draft?.state).toBe('DRAFT');
      expect(draft?.bank_partner).toBe('KCB_TZ');
    });

    test('creates new forward harvest escrow contract in DRAFT state', () => {
      const store = useEnterpriseStore.getState();

      const newContract = store.createEscrowContract({
        buyer_id: 'buyer_zurich_coffee_trading',
        seller_id: 'org-coop-01',
        crop: 'coffee_arabica',
        agreed_grade: 'AA',
        total_kg: 30000,
        price_per_kg_tzs: 8000,
        bank_partner: 'STANBIC_TZ',
        contract_id: 'escrow_cff_2026_custom_001',
      });

      expect(newContract.contract_id).toBe('escrow_cff_2026_custom_001');
      expect(newContract.state).toBe('DRAFT');
      expect(newContract.total_amount_tzs).toBe(240_000_000);
      expect(newContract.bank_partner).toBe('STANBIC_TZ');
      expect(newContract.created_at).toBeGreaterThan(0);

      // Verify contract exists in store
      const inStore = useEnterpriseStore
        .getState()
        .escrowContracts.find((c) => c.contract_id === 'escrow_cff_2026_custom_001');
      expect(inStore).toBeDefined();
      expect(inStore?.state).toBe('DRAFT');
    });

    test('funds draft contract and updates bank deposit reference', () => {
      const store = useEnterpriseStore.getState();

      const contract = store.createEscrowContract({
        buyer_id: 'buyer_oslo_roasters',
        seller_id: 'org-coop-01',
        crop: 'coffee_arabica',
        agreed_grade: 'AA',
        total_kg: 10000,
        price_per_kg_tzs: 7500,
        bank_partner: 'STANBIC_TZ',
      });

      const funded = store.fundEscrowContract(contract.contract_id, 'STANBIC_DEP_77881');
      expect(funded.state).toBe('FUNDED');
      expect(funded.bank_reference).toBe('STANBIC_DEP_77881');
      expect(funded.funded_at).toBeDefined();

      // Attempting to fund again throws InvalidStateTransitionError
      expect(() =>
        useEnterpriseStore.getState().fundEscrowContract(contract.contract_id, 'STANBIC_DEP_DUPE')
      ).toThrow(InvalidStateTransitionError);
    });

    test('orchestrates full delivery verification and produces signed bank settlement instruction', () => {
      const store = useEnterpriseStore.getState();

      // Create and fund contract
      const contract = store.createEscrowContract({
        buyer_id: 'buyer_milan_specialty',
        seller_id: 'org-coop-01',
        crop: 'coffee_arabica',
        agreed_grade: 'AA',
        total_kg: 15000,
        price_per_kg_tzs: 7600,
        bank_partner: 'STANBIC_TZ',
      });
      store.fundEscrowContract(contract.contract_id, 'STANBIC_DEP_MILAN_01');

      // Verify physical delivery & inspection pass
      const verified = store.verifyEscrowDelivery(contract.contract_id, 15000, 'AA');
      expect(verified.state).toBe('INSPECTION_PASSED');
      expect(verified.delivered_kg).toBe(15000);
      expect(verified.inspected_grade).toBe('AA');

      // Authorize settlement payout to seller
      const { contract: settled, instruction } = store.disburseEscrowPayout(
        contract.contract_id,
        '014098231001',
        'Othaya Farmers Cooperative Society'
      );

      // Verify settled state
      expect(settled.state).toBe('SETTLED');
      expect(settled.settled_at).toBeDefined();

      // Verify bank settlement payload structure
      expect(instruction.contract_id).toBe(contract.contract_id);
      expect(instruction.bank_partner).toBe('STANBIC_TZ');
      expect(instruction.bank_reference).toBe('STANBIC_DEP_MILAN_01');
      expect(instruction.beneficiary_account).toBe('014098231001');
      expect(instruction.beneficiary_name).toBe('Othaya Farmers Cooperative Society');
      expect(instruction.amount_tzs).toBe(114_000_000);
      expect(instruction.action).toBe('RELEASE_FUNDS');
      expect(instruction.authorization_token.startsWith('AUTH_')).toBe(true);

      // Verify settlement instruction is appended to ledger
      const instructions = useEnterpriseStore.getState().settlementInstructions;
      expect(instructions.length).toBeGreaterThanOrEqual(1);
      expect(instructions[0].instruction_id).toBe(instruction.instruction_id);
    });

    test('raises dispute on defect and freezes release authorization', () => {
      const store = useEnterpriseStore.getState();

      const contract = store.createEscrowContract({
        buyer_id: 'buyer_antwerp_importers',
        seller_id: 'org-coop-02',
        crop: 'coffee_arabica',
        agreed_grade: 'AA',
        total_kg: 20000,
        price_per_kg_tzs: 7000,
        bank_partner: 'KCB_TZ',
      });
      store.fundEscrowContract(contract.contract_id, 'KCB_DEP_ANT_01');
      store.dispatchEscrowWaybill(contract.contract_id, 'wb_test_dispatch');

      // Deliver and raise dispute for insect damage / mold
      const disputed = store.disputeEscrowContract(
        contract.contract_id,
        'Insect damage 8.4% exceeds export standard 2.0% max threshold'
      );

      expect(disputed.state).toBe('DISPUTED');
      expect(disputed.dispute_reason).toContain('Insect damage 8.4%');

      // Attempting to disburse funds while in dispute must fail
      expect(() =>
        useEnterpriseStore
          .getState()
          .disburseEscrowPayout(contract.contract_id, '014098231001', 'Beneficiary Name')
      ).toThrow(InvalidStateTransitionError);
    });
  });

  // =========================================================================
  // 2. EUDR TRACES-NT XML Dossier Generation from Sourced Lots
  // =========================================================================
  describe('EUDR TRACES-NT XML Dossier Generation', () => {
    test('validates lot polygon geometry against WGS84 standards', () => {
      const store = useEnterpriseStore.getState();
      const lot1 = store.lots[0];

      const validation = store.validateLotPolygon(lot1.id);
      expect(validation.isValid).toBe(true);
      expect(validation.vertexCount).toBeGreaterThanOrEqual(4);
      expect(validation.isClosed).toBe(true);
      expect(validation.error).toBeUndefined();
    });

    test('generates compliant TRACES-NT XML for EU DG SANTE submission', () => {
      const store = useEnterpriseStore.getState();
      const lot = store.lots[0];

      const xml = store.generateTracesNtSubmissionXml(lot.id, 'NL8899001122');

      // Must start with standard XML declaration
      expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);

      // Must contain EU DG SANTE TRACES-NT namespace
      expect(xml).toContain('<TracesDDS xmlns="http://ec.europa.eu/tracesnt/eudr/v1">');

      // Reference and operator identifiers
      expect(xml).toContain(`<ReferenceNumber>EUDR-DDS-${lot.lotNumber}</ReferenceNumber>`);
      expect(xml).toContain('<OperatorEORI>NL8899001122</OperatorEORI>');

      // Commodity code for coffee
      expect(xml).toContain('<CommodityCode>09011100</CommodityCode>');
      expect(xml).toContain(
        '<CommodityName>Coffee, not roasted, not decaffeinated</CommodityName>'
      );
      expect(xml).toContain(`<NetMassKg>${lot.netParchmentWeightKg.toFixed(2)}</NetMassKg>`);

      // Compliance flags
      expect(xml).toContain(
        '<DeforestationFreeStatus>VERIFIED_COMPLIANT</DeforestationFreeStatus>'
      );
      expect(xml).toContain(
        '<CutOffDateCompliance>POST_2020_ZERO_DEFORESTATION_CONFIRMED</CutOffDateCompliance>'
      );
      // Satellite fields are omitted unless a real assessment produced
      // them — no fabricated canopy loss or tile reference may appear.
      expect(xml).not.toContain('<CanopyLossPercent>');
      expect(xml).not.toContain('<Sentinel2TileRef>');

      // WGS84 Polygon coordinates format (6-decimal precision)
      expect(xml).toContain('<Polygon>');
      expect(xml).toContain('<Point><Lat>-0.552000</Lat><Lon>36.944500</Lon></Point>');
      expect(xml).toContain('</Polygon>');
      expect(xml).toContain('</TracesDDS>');
    });

    test('validates and auto-closes polygon rings for newly created lots', () => {
      const store = useEnterpriseStore.getState();

      const newLot = store.createLot({
        lotNumber: 'LOT-2026-TRACES-TEST-01',
        exporterOrgId: 'org-exp-01',
        coopOrgId: 'org-coop-01',
        wetMillId: 'org-mill-01',
        coopName: 'Othaya Farmers Cooperative Society',
        wetMillName: 'Gatugi Wet Mill Station',
        commodity: 'coffee',
        grade: 'AA',
        variety: 'SL28 Single Origin',
        bagCount: 50,
        netParchmentWeightKg: 3000,
        moisturePct: 10.8,
        status: 'ready_for_export',
        eudrLocation: {
          polygonId: 'KE-NYE-TEST-999',
          centroidLatitude: -0.553,
          centroidLongitude: 36.946,
          polygonCoordinates: [
            [-0.554, 36.945],
            [-0.554, 36.947],
            [-0.552, 36.947],
            [-0.552, 36.945],
            [-0.554, 36.945],
          ],
          verifiedDeforestationFree: true,
          assessmentDate: '2026-04-15',
          assessmentAuthority: 'Kenya Forestry Service / EUDR Registry',
        },
      });

      const validation = store.validateLotPolygon(newLot.id);
      expect(validation.isValid).toBe(true);
      expect(validation.isClosed).toBe(true);

      const xml = store.generateTracesNtSubmissionXml(newLot.id);
      expect(xml).toContain('<PlotId>KE-NYE-TEST-999</PlotId>');
      expect(xml).toContain('<NetMassKg>3000.00</NetMassKg>');
    });
  });
});
