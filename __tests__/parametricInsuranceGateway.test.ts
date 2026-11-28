import {
  ParametricInsuranceGateway,
  FarmRiskProfile,
  InsurancePartnerBrokerAdapter,
} from '../lib/insurance/parametricInsuranceGateway';

describe('Parametric Agricultural Insurance Risk Gateway', () => {
  let gateway: ParametricInsuranceGateway;

  const mockProfile: FarmRiskProfile = {
    farmerAgroId: 'AGRO-KE-NKR-08492',
    farmerName: 'John Kiprop',
    phone: '+254722112233',
    plotPolygon: [
      { lat: -0.3031, lon: 36.08 },
      { lat: -0.3031, lon: 36.082 },
      { lat: -0.305, lon: 36.082 },
      { lat: -0.305, lon: 36.08 },
      { lat: -0.3031, lon: 36.08 },
    ],
    cropType: 'Maize',
    seasonName: 'Long Rains 2026',
    hectares: 2.5,
    expectedYieldKgPerHa: 3200,
    country: 'KE',
    historicalRainfallDeficitPct: 35,
    meanHistoricalNdvi: 0.42,
  };

  beforeEach(() => {
    gateway = new ParametricInsuranceGateway();
  });

  test('calculates agricultural risk score and recommended underwriting terms', () => {
    const assessment = gateway.assessPlotRisk(mockProfile);

    expect(assessment.riskScore).toBeGreaterThanOrEqual(10);
    expect(assessment.riskScore).toBeLessThanOrEqual(100);
    expect(assessment.droughtVulnerability).toMatch(/LOW|MEDIUM|HIGH|EXTREME/);
    expect(assessment.recommendedSumInsuredPerHa).toBe(45000); // KES
    expect(assessment.triggerRainfallThresholdMm).toBe(50.0);
    expect(assessment.benchmarkPremiumRatePct).toBeGreaterThan(0);
  });

  test('requests policy quote and tracks lifecycle state machine', async () => {
    const policy = await gateway.requestPartnerPolicy({
      partnerName: 'Pula Advisors / Jubilee Consortium',
      profile: mockProfile,
    });

    expect(policy.status).toBe('QUOTE_REQUESTED');
    expect(policy.currency).toBe('KES');
    expect(policy.sumInsured).toBe(2.5 * 45000);
    expect(policy.premiumAmount).toBeGreaterThan(0);
    expect(policy.auditTrail.length).toBe(1);
  });

  test('supports partner broker adapter interface without vendor lock-in', async () => {
    const mockPartnerAdapter: InsurancePartnerBrokerAdapter = {
      partnerName: 'ACRE_Africa_Underwriting',
      isLicensedBroker: true,
      requestPolicyQuote: jest.fn().mockResolvedValue({
        partnerQuoteRef: 'ACRE-2026-991',
        premiumAmount: 6800,
        sumInsured: 120000,
        currency: 'KES',
      }),
      bindPolicyCertificate: jest.fn().mockResolvedValue({
        officialPolicyNumber: 'JUB-ACRE-POL-2026-004',
      }),
      notifyTriggerAndInitiateClaim: jest.fn().mockResolvedValue({
        claimRef: 'CLM-2026-88',
        approvedPayoutAmount: 120000,
        disbursementMethod: 'PAWAPAY_MOBILE_MONEY',
      }),
    };

    gateway.registerPartnerAdapter(mockPartnerAdapter);

    const policy = await gateway.requestPartnerPolicy({
      partnerName: 'ACRE_Africa_Underwriting',
      profile: mockProfile,
    });

    expect(mockPartnerAdapter.requestPolicyQuote).toHaveBeenCalled();
    expect(policy.premiumAmount).toBe(6800);
    expect(policy.sumInsured).toBe(120000);
  });

  test('evaluates satellite observations and automatically triggers claims upon drought breach', async () => {
    const policy = await gateway.requestPartnerPolicy({
      partnerName: 'Generic_Partner',
      profile: mockProfile,
    });

    // Activate policy
    gateway.activatePolicy(policy.policyId, 'MPESA_RCT_20260401_001');
    expect(policy.status).toBe('ACTIVE');

    // Normal rainfall observation (60mm > 50mm trigger) -> No breach
    const normalEval = await gateway.evaluateSatelliteTrigger({
      policyId: policy.policyId,
      observedMetric: 62.5,
      dataSource: 'CHIRPS-5km-Rainfall-Grid',
    });
    expect(normalEval.triggerBreached).toBe(false);
    expect(policy.status).toBe('ACTIVE');

    // Severe drought observation (28mm <= 50mm trigger) -> Breach triggered
    const droughtEval = await gateway.evaluateSatelliteTrigger({
      policyId: policy.policyId,
      observedMetric: 28.0,
      dataSource: 'CHIRPS-5km-Rainfall-Grid',
    });
    expect(droughtEval.triggerBreached).toBe(true);
    expect(policy.status).toBe('TRIGGER_MET');
    expect(policy.payoutAmountTriggered).toBe(policy.sumInsured);

    // Settle claim
    gateway.settleClaimPayout(policy.policyId, 'PAWAPAY_PAYOUT_TX_77210');
    expect(policy.status).toBe('SETTLED');
    expect(policy.payoutTransactionId).toBe('PAWAPAY_PAYOUT_TX_77210');
  });
});
