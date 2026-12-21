/**
 * RillField — End-to-End Platform Pillars & Hardware Calibration Integration Tests
 *
 * Verifies all 4 core strategic pillars, MiroFish simulation calibrations,
 * EUDR TRACES-NT due diligence packaging, VRA prescriptions, and physical IoT telemetry fleet.
 */

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import {
  InputSupplierOrchestrator,
  MIROFISH_CALIBRATED_SUPPLY_CONFIG,
} from '../lib/supply/inputSupplierOrchestrator';
import { ParametricInsuranceGateway } from '../lib/insurance/parametricInsuranceGateway';
import { OnDeviceModelOrchestrator } from '../lib/ai/onDeviceModelOrchestrator';
import { UnifiedMarketplaceEngine } from '../lib/marketplace/unifiedMarketplaceEngine';
import {
  packageIntakeBatchForEudr,
  verifyEudrDdsResultIntegrity,
  generateTracesNtPacketFile,
} from '../lib/compliance/eudrDueDiligencePackager';
import { generateVraPrescription } from '../lib/precision/vraEngine';
import { defaultMobileMoneyGateway } from '../lib/payments/mobileMoneyGateway';
import {
  parseHerdTagLoraPayload,
  evaluateRfidGateSorting,
  calculateSprayingSwath,
  computeNdviAndNdre,
  estimateSoilMapping,
  parseSdi12ProbeData,
  evaluateDualZoneControls,
  parseAS7265xSpectralVector,
  analyzeGrainSample,
  generateSpectrometerOledPayload,
} from '../lib/iot/hardwareTelemetryFleet';
import { useFarmDataStore } from '../store/useFarmDataStore';

describe('RillField End-to-End Platform Pillars & IoT Calibration Suite', () => {
  beforeEach(() => {
    useFarmDataStore.setState({
      orders: [],
      insurance: [],
      ledger: [],
    });
  });

  it('Pillar 1: enforces MiroFish-calibrated SLAs and persists WhatsApp PO + 6-digit OTP in store', async () => {
    expect(MIROFISH_CALIBRATED_SUPPLY_CONFIG.PEAK_HOUR_PO_TIMEOUT_MINUTES).toBe(90);
    expect(MIROFISH_CALIBRATED_SUPPLY_CONFIG.ESCROW_INSTANT_SETTLEMENT_SLA_SECONDS).toBe(15);
    expect(MIROFISH_CALIBRATED_SUPPLY_CONFIG.ENABLE_OFFLINE_HMAC_OTP_VALIDATION).toBe(true);

    const orchestrator = new InputSupplierOrchestrator();
    const tzSuppliers = orchestrator.getSuppliers('TZ');
    expect(tzSuppliers.length).toBeGreaterThan(0);
    const supplierId = tzSuppliers[0].id;
    const catalogue = orchestrator.getCatalogue(supplierId);
    expect(catalogue.length).toBeGreaterThan(0);

    const po = orchestrator.createPurchaseOrder({
      buyerFarmerId: 'FARMER-ARUSHA-01',
      buyerFarmerName: 'Juma Kimei',
      buyerFarmerPhone: '+255754112233',
      supplierId,
      lines: [{ catalogueItemId: catalogue[0].id, quantity: 3 }],
      collectionPoint: 'Ngaramtoni Depot, Arusha',
    });

    const dispatch = await orchestrator.dispatchPurchaseOrder(po.id);
    expect(dispatch.success).toBe(true);
    expect(dispatch.po.poNumber).toMatch(/^PO-TZ-/);
    expect(dispatch.po.pickupVerificationCode).toMatch(/^\d{6}$/);

    useFarmDataStore.getState().placeOrder({
      supplierId: 's1',
      itemName: `${catalogue[0].brand} (${catalogue[0].packSize})`,
      qty: 3,
      unit: 'bag',
      totalTZS: dispatch.po.totalAmount,
      expectedDelivery: new Date().toISOString(),
      poNumber: dispatch.po.poNumber,
      pickupVerificationCode: dispatch.po.pickupVerificationCode,
      whatsappDispatchedAt: dispatch.po.whatsappDispatchedAt,
    });

    const storedOrders = useFarmDataStore.getState().orders;
    expect(storedOrders).toHaveLength(1);
    expect(storedOrders[0].poNumber).toBe(dispatch.po.poNumber);
    expect(storedOrders[0].pickupVerificationCode).toBe(dispatch.po.pickupVerificationCode);

    orchestrator.processInboundSupplierWebhook({
      poNumber: dispatch.po.poNumber,
      action: 'CONFIRM',
    });

    const verified = orchestrator.verifyPickupAndFulfill(
      dispatch.po.id,
      dispatch.po.pickupVerificationCode
    );
    expect(verified.success).toBe(true);
    expect(verified.po.status).toBe('FULFILLED');
  });

  it('Pillar 1 (TLA+ Statechart Replay): executes 90-minute timeout auto-cascade to backup dealer and cancels if backup lacks stock', async () => {
    const orchestrator = new InputSupplierOrchestrator();
    const primaryDealerId = 'SUP-TZ-ARU-001';
    const backupDealerId = 'SUP-TZ-MOS-002';

    const primaryCatBefore = orchestrator
      .getCatalogue(primaryDealerId)
      .find((c) => c.sku === 'YM-POWER-50KG-TZ')!;
    const backupCatBefore = orchestrator
      .getCatalogue(backupDealerId)
      .find((c) => c.sku === 'YM-POWER-50KG-TZ')!;
    const initialPrimaryStock = primaryCatBefore.inStockQuantity;
    const initialBackupStock = backupCatBefore.inStockQuantity;

    const po = orchestrator.createPurchaseOrder({
      buyerFarmerId: 'FARMER-ARUSHA-02',
      buyerFarmerName: 'Amina Mollel',
      buyerFarmerPhone: '+255754998877',
      supplierId: primaryDealerId,
      lines: [{ catalogueItemId: primaryCatBefore.id, quantity: 5 }],
      collectionPoint: 'Moshi Central Depot',
    });
    expect(primaryCatBefore.inStockQuantity).toBe(initialPrimaryStock - 5);

    await orchestrator.dispatchPurchaseOrder(po.id);

    // Before 90 minutes: not eligible to cascade
    const earlyAttempt = orchestrator.cascadeTimedOutPurchaseOrder(po.id, 45);
    expect(earlyAttempt.status).toBe('NOT_ELIGIBLE');

    // At 90 minutes: cascades from SUP-TZ-ARU-001 to SUP-TZ-MOS-002 and transfers inventory reservation
    const cascaded = orchestrator.cascadeTimedOutPurchaseOrder(po.id, 90);
    expect(cascaded.status).toBe('CASCADED_TO_BACKUP');
    if (cascaded.status === 'CASCADED_TO_BACKUP') {
      expect(cascaded.previousSupplierId).toBe(primaryDealerId);
      expect(cascaded.backupSupplierId).toBe(backupDealerId);
      expect(cascaded.po.supplierId).toBe(backupDealerId);
      expect(cascaded.po.cascadedFromSupplierId).toBe(primaryDealerId);
      expect(cascaded.po.cascadeCount).toBe(1);
    }
    expect(primaryCatBefore.inStockQuantity).toBe(initialPrimaryStock);
    expect(backupCatBefore.inStockQuantity).toBe(initialBackupStock - 5);

    // Backup dealer confirms and farmer completes 6-digit OTP pickup
    orchestrator.processInboundSupplierWebhook({
      poNumber: po.poNumber,
      action: 'CONFIRM',
    });
    const fulfilled = orchestrator.verifyPickupAndFulfill(po.id, po.pickupVerificationCode);
    expect(fulfilled.success).toBe(true);
    expect(fulfilled.po.status).toBe('FULFILLED');

    // Second TLA+ path: SKU only stocked by primary dealer (VET-DIP-1L-TZ) cancels and restores stock on 90m timeout
    const vetItem = orchestrator
      .getCatalogue(primaryDealerId)
      .find((c) => c.sku === 'VET-DIP-1L-TZ')!;
    const initialVetStock = vetItem.inStockQuantity;
    const vetPo = orchestrator.createPurchaseOrder({
      buyerFarmerId: 'FARMER-ARUSHA-03',
      buyerFarmerName: 'Baraka Lema',
      buyerFarmerPhone: '+255754332211',
      supplierId: primaryDealerId,
      lines: [{ catalogueItemId: vetItem.id, quantity: 4 }],
      collectionPoint: 'Arusha Depot',
    });
    expect(vetItem.inStockQuantity).toBe(initialVetStock - 4);
    await orchestrator.dispatchPurchaseOrder(vetPo.id);

    const cancelledOutcome = orchestrator.cascadeTimedOutPurchaseOrder(vetPo.id, 95);
    expect(cancelledOutcome.status).toBe('CANCELLED_NO_BACKUP_STOCK');
    expect(vetPo.status).toBe('CANCELLED');
    expect(vetItem.inStockQuantity).toBe(initialVetStock);
  });

  it('Pillar 2: executes parametric insurance risk scoring, satellite trigger breach, and store settlement', async () => {
    const gateway = new ParametricInsuranceGateway();
    const profile = {
      farmerAgroId: 'TZ-AGRO-7819',
      farmerName: 'Neema Massawe',
      phone: '+255712345678',
      plotPolygon: [
        { lat: -3.3667, lon: 36.6833 },
        { lat: -3.367, lon: 36.685 },
        { lat: -3.369, lon: 36.6845 },
      ],
      cropType: 'Maize',
      seasonName: 'Masika 2026',
      hectares: 1.5,
      expectedYieldKgPerHa: 2800,
      country: 'TZ' as const,
      historicalRainfallDeficitPct: 35,
      meanHistoricalNdvi: 0.4,
    };

    const risk = gateway.assessPlotRisk(profile);
    expect(risk.riskScore).toBeGreaterThanOrEqual(40);
    expect(risk.triggerRainfallThresholdMm).toBe(50);

    const policy = await gateway.requestPartnerPolicy({
      partnerName: 'Jubilee Insurance',
      profile,
    });
    const active = gateway.activatePolicy(policy.policyId, 'MPESA-BIMA-TX100');
    expect(active.status).toBe('ACTIVE');

    useFarmDataStore.getState().enrollPolicy('p_jubilee', {
      product: 'Mazao Bima — Crop Index Cover',
      provider: 'Jubilee Insurance',
      coverage: 'crop',
      premiumTZS: 55_000,
      payoutMaxTZS: 1_500_000,
      termMonths: 6,
      parametricPolicyId: active.policyId,
      statutoryPolicyNumber: active.policyNumber,
      satelliteRiskScore: risk.riskScore,
      triggerThresholdMm: active.triggerThreshold,
    });

    const evalRes = await gateway.evaluateSatelliteTrigger({
      policyId: active.policyId,
      observedMetric: 34.2,
      dataSource: 'CHIRPS-Copernicus-5km',
    });
    expect(evalRes.triggerBreached).toBe(true);

    const settled = gateway.settleClaimPayout(active.policyId, 'PWPY-SETTLE-881');
    expect(settled.status).toBe('SETTLED');

    useFarmDataStore
      .getState()
      .fileClaim(
        'p_jubilee',
        'CHIRPS rainfall deficit breach (34.2mm < 50mm)',
        1_500_000,
        'PWPY-SETTLE-881'
      );

    const storedPolicy = useFarmDataStore.getState().insurance.find((p) => p.id === 'p_jubilee');
    expect(storedPolicy?.status).toBe('claimed');
    expect(storedPolicy?.payoutTxId).toBe('PWPY-SETTLE-881');
  });

  it('Pillar 3: enforces <=75MB APK ceiling, 2GB RAM governor, and offline INT8 crop pathology diagnosis', async () => {
    const orchestrator = new OnDeviceModelOrchestrator();
    const footprint = orchestrator.getInitialApkDownloadFootprint();
    expect(footprint.totalInitialDownloadMb).toBeLessThanOrEqual(75.0);
    expect(footprint.fitsPreferredTarget).toBe(true);

    const hwProfile = {
      deviceBrand: 'Tecno',
      modelName: 'Spark Go 2024',
      totalRamMb: 2048,
      freeStorageMb: 640,
      hasNpuDelegate: false,
      osVersion: 'Android 13',
      networkConnectivity: 'OFFLINE' as const,
    };

    const execProfile = orchestrator.evaluateDeviceExecutionProfile(hwProfile);
    expect(execProfile.executionMode).toBe('LOW_MEMORY_SINGLE_THREAD');
    expect(execProfile.maxInferenceBatchSize).toBe(1);

    const diag = await orchestrator.diagnoseCropImage({
      imageUri: 'file:///tmp/maize_leaf.jpg',
      cropHint: 'Maize',
      hwProfile,
      cloudFallbackAllowed: false,
    });
    expect(diag.isLocalInference).toBe(true);
    expect(diag.cascadedToCloud).toBe(false);
    expect(diag.confidenceScore).toBeGreaterThanOrEqual(0.85);
  });

  it('Pillar 4 & Unified Marketplace: links EUDR DDS TRACES-NT packet with non-custodial escrow produce orders', () => {
    const engine = new UnifiedMarketplaceEngine();
    const listing = engine.publishProduceLot({
      cooperativeId: 'COOP-KNCU-01',
      cooperativeName: 'Kilimanjaro Native Co-operative Union',
      commodity: 'COFFEE_ARABICA',
      grade: 'PREMIUM_EXPORT',
      totalNetWeightKg: 18000,
      pricePerKg: 6.85,
      currency: 'USD',
      warehouseDepotLocation: 'Moshi Bonded Warehouse',
      wetMillFactoryName: 'Marangu Wet Mill',
      harvestSeason: '2026 Main Crop',
      farmerPlots: [
        {
          farmerAgroId: 'AGRO-MOSHI-101',
          coordinates: [
            { lat: -3.2845, lon: 37.5211 },
            { lat: -3.2835, lon: 37.5211 },
            { lat: -3.2835, lon: 37.5221 },
          ],
          hectares: 3.2,
          isEudrCompliant: true,
        },
      ],
      intakeTicketIds: ['TKT-MAR-001', 'TKT-MAR-002'],
    });

    const order = engine.createProduceOrder({
      buyerId: 'EXP-DORMANS-01',
      buyerName: 'Dormans Coffee Exports',
      listingId: listing.listingId,
      orderWeightKg: 6000,
    });
    const funded = engine.advanceOrderStatus(order.orderId, 'ESCROW_FUNDED');
    expect(funded.status).toBe('ESCROW_FUNDED');
    expect(funded.eudrTraceabilityDdsRef).toMatch(/^sha256_/);

    const ddsResult = packageIntakeBatchForEudr({
      ddsReference: 'DDS-LOT-2026-MOSHI-01',
      batchId: 'LOT-2026-MOSHI-01',
      operatorEori: 'TZ998877665544',
      cooperative: {
        cooperativeId: 'COOP-KNCU-01',
        cooperativeName: 'Kilimanjaro Native Co-operative Union',
        wetMillId: 'WM-MARANGU-01',
        wetMillName: 'Marangu Wet Mill',
        country: 'TZ',
      },
      commodityType: 'coffee_arabica',
      intakeTickets: [
        {
          ticketId: 'TKT-MAR-001',
          farmerAgroId: 'AGRO-MOSHI-101',
          netWeightKg: 6000,
          plotId: 'PLOT-MOSHI-101',
        },
      ],
      farmPlots: [
        {
          plotId: 'PLOT-MOSHI-101',
          farmerAgroId: 'AGRO-MOSHI-101',
          country: 'TZ',
          region: 'Kilimanjaro',
          polygon: [
            { lat: -3.2845, lon: 37.5211 },
            { lat: -3.2835, lon: 37.5211 },
            { lat: -3.2835, lon: 37.5221 },
            { lat: -3.2845, lon: 37.5221 },
            { lat: -3.2845, lon: 37.5211 },
          ],
          areaHectares: 3.2,
        },
      ],
    });

    expect(verifyEudrDdsResultIntegrity(ddsResult)).toBe(true);
    const packetFile = generateTracesNtPacketFile(ddsResult);
    expect(packetFile.xmlString).toContain('xmlns="http://ec.europa.eu/tracesnt/eudr/v1"');
  });

  it('Physical IoT & VRA Calibration: verifies HerdTag LoRa, Hexacopter RTK, SDI-12 Solar, AS7265x Spectrometer, and VRA GeoJSON', () => {
    // 1. HerdTag LoRa + RFID Gate
    const tag = parseHerdTagLoraPayload('018501A400F001681E0F6E01093E', 'TAG-COW-ARUSHA-04');
    const gate = evaluateRfidGateSorting('GATE-01', 'COW-04', tag);
    expect(tag.bodyTemperatureC).toBeCloseTo(38.9, 1);
    expect(gate.assignedLane).toBe('PASTURE');

    // 2. Hexacopter Swath + NDVI/Soil
    const swath = calculateSprayingSwath({
      targetRateLitersPerHa: 45,
      flightSpeedMps: 4.2,
      swathWidthMeters: 5.5,
    });
    expect(swath.requiredFlowRateLMin).toBeGreaterThan(0);

    const multispec = { red: 0.08, redEdge: 0.34, nir: 0.56, green: 0.14, blue: 0.06 };
    const ndvi = computeNdviAndNdre(multispec);
    const soil = estimateSoilMapping(multispec);
    expect(ndvi.ndvi).toBeGreaterThan(0.5);
    expect(soil.estimatedPh).toBeGreaterThan(4.5);

    // 3. Solar 4G SDI-12 Irrigation Controller
    const probe = parseSdi12ProbeData('PROBE-01', [
      { depthCm: 10, vwcMoisturePct: 24.5, soilTemperatureC: 25.0, ecDsM: 1.1 },
      { depthCm: 30, vwcMoisturePct: 22.8, soilTemperatureC: 24.2, ecDsM: 1.2 },
      { depthCm: 60, vwcMoisturePct: 27.0, soilTemperatureC: 23.8, ecDsM: 1.3 },
    ]);
    const ctrl = evaluateDualZoneControls(
      {
        zoneId: 1,
        zoneName: 'Zone 1',
        state: 'OPEN',
        openDurationSeconds: 600,
        scheduledDurationSeconds: 1200,
        flowRateLMin: 18,
        totalLitersToday: 300,
        lifetimeLiters: 12000,
      },
      {
        zoneId: 2,
        zoneName: 'Zone 2',
        state: 'CLOSED',
        openDurationSeconds: 0,
        scheduledDurationSeconds: 1200,
        flowRateLMin: 0,
        totalLitersToday: 100,
        lifetimeLiters: 5000,
      }
    );
    expect(probe.wiltingRisk).toBe(false);
    expect(ctrl.leakDetected).toBe(false);

    // 4. AS7265x Spectrometer
    const channels = parseAS7265xSpectralVector([
      18, 22, 24, 30, 48, 72, 85, 92, 110, 125, 140, 165, 190, 215, 220, 155, 150, 135,
    ]);
    const grain = analyzeGrainSample('SMP-01', 'COFFEE_PARCHMENT', channels);
    const oled = generateSpectrometerOledPayload(grain, 'SYNC_COMPLETE');
    expect(oled.line1).toContain('MOIST:');

    // 5. VRA Prescription GeoJSON
    const vra = generateVraPrescription(
      'ZONE-1',
      'maize',
      [
        { cell_id: 'C1', lat: -3.36, lon: 36.68, ndvi: 0.72 },
        { cell_id: 'C2', lat: -3.361, lon: 36.681, ndvi: 0.31 },
      ],
      0.25
    );
    expect(vra.geojson_feature_collection.features).toHaveLength(2);
    expect(vra.total_nitrogen_kg).toBeGreaterThan(0);
  });

  it('Subscription Upgrade Gateway: normalizes TZ M-Pesa MSISDN, queues STK Push checkout, and processes webhook settlement', () => {
    const normalized = defaultMobileMoneyGateway.normalizePhoneNumber('0754123456', 'TZ');
    expect(normalized).toBe('255754123456');
    const provider = defaultMobileMoneyGateway.resolveProvider(normalized);
    expect(provider).toBe('VODACOM_TZ');

    const paymentId = 'SUB-PREMIUM-TEST-01';
    const queued = defaultMobileMoneyGateway.queuePayment({
      paymentId,
      coopId: 'KILIMO-SUBS-TZ',
      recipient: {
        phoneNumber: normalized,
        name: 'Juma Mushi',
        memberNumber: 'AGRO-TZ-MOSHI-01',
      },
      amount: 15000,
      currency: 'TZS',
      remarks: 'RillField Premium Subscription',
    });
    expect(queued.success).toBe(true);
    expect(queued.record?.status).toBe('QUEUED');

    const settled = defaultMobileMoneyGateway.processWebhook({
      paymentId,
      transactionId: 'MPESA-VODACOM_TZ-998877',
      status: 'SUCCESS',
      provider,
      resultCode: '0',
      resultDesc: 'STK Push Confirmed',
    });
    expect(settled.success).toBe(true);
    expect(settled.record?.status).toBe('COMPLETED');
    expect(settled.record?.externalTransactionId).toBe('MPESA-VODACOM_TZ-998877');
  });
});
