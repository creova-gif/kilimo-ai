/**
 * RillField — Parametric Agricultural Insurance Risk Intelligence & Partner Gateway
 *
 * Implements a partner-led model where regulated insurance activities
 * and policy issuance are managed by licensed underwriters/brokers
 * (e.g. Pula Advisors, ACRE Africa, Jubilee Insurance), while RillField provides:
 *   1. Agricultural risk intelligence & satellite scoring (CHIRPS & Sentinel-2)
 *   2. Farmer geolocation & crop asset data management
 *   3. Weather-index trigger calculation & breach monitoring
 *   4. Insurance partner integration APIs & automated claims dispatch
 */

export type InsuranceIndexType =
  | 'DROUGHT_RAINFALL_DEFICIT'
  | 'EXCESS_RAINFALL_FLOOD'
  | 'HEAT_STRESS_DEGREE_DAYS'
  | 'NDVI_VEGETATION_LOSS';

export type PolicyLifecycleState =
  | 'QUOTE_REQUESTED'
  | 'POLICY_ISSUED'
  | 'ACTIVE'
  | 'TRIGGER_MET'
  | 'CLAIM_VERIFIED'
  | 'PAYOUT_INITIATED'
  | 'SETTLED'
  | 'EXPIRED';

export interface FarmRiskProfile {
  farmerAgroId: string;
  farmerName: string;
  phone: string;
  plotPolygon: { lat: number; lon: number }[];
  cropType: string; // e.g. 'Maize', 'Coffee', 'Sorghum'
  seasonName: string; // e.g. 'Long Rains 2026'
  hectares: number;
  expectedYieldKgPerHa: number;
  country: 'KE' | 'TZ';
  historicalRainfallDeficitPct: number; // 0 - 100%
  meanHistoricalNdvi: number; // 0.0 - 1.0
}

export interface RiskIntelligenceAssessment {
  riskScore: number; // 0 - 100 (higher = riskier)
  droughtVulnerability: 'LOW' | 'MEDIUM' | 'HIGH' | 'EXTREME';
  excessRainVulnerability: 'LOW' | 'MEDIUM' | 'HIGH';
  recommendedSumInsuredPerHa: number;
  recommendedIndexType: InsuranceIndexType;
  triggerRainfallThresholdMm: number; // e.g. < 45mm in 21 days
  benchmarkPremiumRatePct: number; // e.g. 6.5% of sum insured
}

export interface ParametricPolicy {
  policyId: string;
  policyNumber: string; // Statutory underwriter number
  partnerBroker: string; // e.g. 'Pula Advisors / Jubilee Insurance'
  farmerAgroId: string;
  farmerName: string;
  phone: string;
  country: 'KE' | 'TZ';
  cropType: string;
  hectares: number;
  sumInsured: number;
  premiumAmount: number;
  currency: 'KES' | 'TZS';
  coverageStartDate: string;
  coverageEndDate: string;
  indexType: InsuranceIndexType;
  triggerThreshold: number; // e.g. 45 mm or 25% NDVI drop
  currentObservedMetric: number;
  status: PolicyLifecycleState;
  payoutAmountTriggered?: number;
  payoutTransactionId?: string;
  auditTrail: { timestamp: string; state: PolicyLifecycleState; note: string }[];
}

/**
 * Interface that all external insurance partner brokers must satisfy.
 */
export interface InsurancePartnerBrokerAdapter {
  partnerName: string;
  isLicensedBroker: boolean;
  requestPolicyQuote(
    profile: FarmRiskProfile,
    riskAssessment: RiskIntelligenceAssessment
  ): Promise<{
    partnerQuoteRef: string;
    premiumAmount: number;
    sumInsured: number;
    currency: 'KES' | 'TZS';
  }>;
  bindPolicyCertificate(
    quoteRef: string,
    farmerAgroId: string
  ): Promise<{
    officialPolicyNumber: string;
    certificatePdfUrl?: string;
  }>;
  notifyTriggerAndInitiateClaim(
    policy: ParametricPolicy,
    evidence: {
      satelliteSource: string;
      observedValue: number;
      breachDate: string;
    }
  ): Promise<{
    claimRef: string;
    approvedPayoutAmount: number;
    disbursementMethod: 'PAWAPAY_MOBILE_MONEY' | 'BANK_TRANSFER';
  }>;
}

export class ParametricInsuranceGateway {
  private policies: Map<string, ParametricPolicy> = new Map();
  private partnerAdapters: Map<string, InsurancePartnerBrokerAdapter> = new Map();

  /**
   * Registers a licensed partner broker adapter.
   */
  public registerPartnerAdapter(adapter: InsurancePartnerBrokerAdapter): void {
    this.partnerAdapters.set(adapter.partnerName, adapter);
  }

  /**
   * Evaluates agronomic and satellite risk for a farm plot to generate
   * underwriting intelligence for partner insurers.
   */
  public assessPlotRisk(profile: FarmRiskProfile): RiskIntelligenceAssessment {
    let score = 25; // baseline

    // Drought vulnerability weighting
    if (profile.historicalRainfallDeficitPct > 40) {
      score += 35;
    } else if (profile.historicalRainfallDeficitPct > 20) {
      score += 20;
    }

    // Historical vegetative vigor (NDVI)
    if (profile.meanHistoricalNdvi < 0.35) {
      score += 25;
    } else if (profile.meanHistoricalNdvi < 0.5) {
      score += 15;
    }

    score = Math.min(95, Math.max(10, score));

    const droughtVuln: 'LOW' | 'MEDIUM' | 'HIGH' | 'EXTREME' =
      score > 75 ? 'EXTREME' : score > 50 ? 'HIGH' : score > 30 ? 'MEDIUM' : 'LOW';

    const baseSumPerHa = profile.country === 'KE' ? 45000 : 850000; // KES or TZS
    const premiumRate = score > 60 ? 0.085 : score > 40 ? 0.065 : 0.045;

    return {
      riskScore: score,
      droughtVulnerability: droughtVuln,
      excessRainVulnerability: score > 70 ? 'HIGH' : 'LOW',
      recommendedSumInsuredPerHa: baseSumPerHa,
      recommendedIndexType: 'DROUGHT_RAINFALL_DEFICIT',
      triggerRainfallThresholdMm: 50.0, // mm cumulative across dry spell
      benchmarkPremiumRatePct: Number((premiumRate * 100).toFixed(1)),
    };
  }

  /**
   * Requests a quote and creates a pending policy within RillField.
   */
  public async requestPartnerPolicy(params: {
    partnerName: string;
    profile: FarmRiskProfile;
  }): Promise<ParametricPolicy> {
    const assessment = this.assessPlotRisk(params.profile);
    const adapter = this.partnerAdapters.get(params.partnerName);

    let premium =
      params.profile.hectares *
      assessment.recommendedSumInsuredPerHa *
      (assessment.benchmarkPremiumRatePct / 100);
    let sumInsured = params.profile.hectares * assessment.recommendedSumInsuredPerHa;
    let quoteRef = `Q-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    if (adapter) {
      const quote = await adapter.requestPolicyQuote(params.profile, assessment);
      premium = quote.premiumAmount;
      sumInsured = quote.sumInsured;
      quoteRef = quote.partnerQuoteRef;
    }

    const policyId = `POL_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const currency = params.profile.country === 'KE' ? 'KES' : 'TZS';

    const policy: ParametricPolicy = {
      policyId,
      policyNumber: `KILIMO-${params.profile.country}-${quoteRef}`,
      partnerBroker: params.partnerName,
      farmerAgroId: params.profile.farmerAgroId,
      farmerName: params.profile.farmerName,
      phone: params.profile.phone,
      country: params.profile.country,
      cropType: params.profile.cropType,
      hectares: params.profile.hectares,
      sumInsured,
      premiumAmount: premium,
      currency,
      coverageStartDate: new Date().toISOString(),
      coverageEndDate: new Date(Date.now() + 120 * 86400000).toISOString(), // 120 days
      indexType: assessment.recommendedIndexType,
      triggerThreshold: assessment.triggerRainfallThresholdMm,
      currentObservedMetric: 0,
      status: 'QUOTE_REQUESTED',
      auditTrail: [
        {
          timestamp: new Date().toISOString(),
          state: 'QUOTE_REQUESTED',
          note: `Quote created based on risk assessment score ${assessment.riskScore}/100`,
        },
      ],
    };

    this.policies.set(policy.policyId, policy);
    return policy;
  }

  /**
   * Activates policy upon premium collection confirmation via M-Pesa/MoMo.
   */
  public activatePolicy(policyId: string, paymentTransactionRef: string): ParametricPolicy {
    const policy = this.policies.get(policyId);
    if (!policy) throw new Error(`Policy ${policyId} not found`);

    policy.status = 'ACTIVE';
    policy.auditTrail.push({
      timestamp: new Date().toISOString(),
      state: 'ACTIVE',
      note: `Premium paid via ${paymentTransactionRef}. Policy officially active.`,
    });

    return policy;
  }

  /**
   * Monitors satellite weather observation streams (CHIRPS/Copernicus).
   * Automatically triggers parametric claims when rainfall or NDVI triggers are breached.
   */
  public async evaluateSatelliteTrigger(params: {
    policyId: string;
    observedMetric: number;
    dataSource: string; // e.g. 'CHIRPS-5km-Grid' or 'Sentinel-2-NDVI'
  }): Promise<{ triggerBreached: boolean; policy: ParametricPolicy }> {
    const policy = this.policies.get(params.policyId);
    if (!policy) throw new Error(`Policy ${params.policyId} not found`);

    if (policy.status !== 'ACTIVE') {
      return { triggerBreached: false, policy };
    }

    policy.currentObservedMetric = params.observedMetric;

    // For drought, breach occurs when cumulative rainfall is below the trigger threshold
    const isBreached =
      policy.indexType === 'DROUGHT_RAINFALL_DEFICIT'
        ? params.observedMetric <= policy.triggerThreshold
        : params.observedMetric >= policy.triggerThreshold;

    if (isBreached) {
      policy.status = 'TRIGGER_MET';
      policy.payoutAmountTriggered = policy.sumInsured;
      policy.auditTrail.push({
        timestamp: new Date().toISOString(),
        state: 'TRIGGER_MET',
        note: `Parametric threshold breached: observed ${params.observedMetric} against trigger ${policy.triggerThreshold} via ${params.dataSource}`,
      });

      // Notify partner broker if adapter registered
      const adapter = this.partnerAdapters.get(policy.partnerBroker);
      if (adapter) {
        await adapter.notifyTriggerAndInitiateClaim(policy, {
          satelliteSource: params.dataSource,
          observedValue: params.observedMetric,
          breachDate: new Date().toISOString(),
        });
      }
    }

    return { triggerBreached: isBreached, policy };
  }

  /**
   * Executes automated claim settlement payload to PawaPay mobile money wallet.
   */
  public settleClaimPayout(policyId: string, payoutTxId: string): ParametricPolicy {
    const policy = this.policies.get(policyId);
    if (!policy) throw new Error(`Policy ${policyId} not found`);

    policy.status = 'SETTLED';
    policy.payoutTransactionId = payoutTxId;
    policy.auditTrail.push({
      timestamp: new Date().toISOString(),
      state: 'SETTLED',
      note: `Claim paid: ${policy.payoutAmountTriggered} ${policy.currency} disbursed to ${policy.phone} (Tx: ${payoutTxId})`,
    });

    return policy;
  }

  public getPolicy(policyId: string): ParametricPolicy | undefined {
    return this.policies.get(policyId);
  }
}
