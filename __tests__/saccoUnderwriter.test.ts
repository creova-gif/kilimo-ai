/**
 * Comprehensive Unit Tests for Open Banking PlotBadge Credit Passport & SACCO Underwriting Gateway
 *
 * Covers:
 * 1. Lender Registry & Product configurations
 * 2. Agronomic DPR calculations across East African crops
 * 3. 60-Second underwriting decision engine (Approvals, Caps, Declines, Referrals)
 * 4. Off-taker seasonal harvest deduction schedules (bullet / bi-annual)
 * 5. Tamper-evident SHA-256 Credit Passport generation, verification, and tamper detection
 */

import {
  LENDER_REGISTRY,
  LOAN_PRODUCTS,
  evaluateDebtToProductionRatio,
  generateRepaymentSchedule,
  underwriteLoanApplication,
  generateCreditPassportToken,
  verifyCreditPassportToken,
  buildCanonicalPassportString,
  computePassportIntegrityHash,
  getLenderProfile,
  getLoanProduct,
  getCropBenchmark,
  type LoanApplicationRequest,
  type CooperativeOfftakerAgreement,
} from '../lib/credit/saccoUnderwriter';
import type { AgroIdScoreResult } from '../lib/agroid/scoreEngine';

describe('Open Banking PlotBadge Credit Passport & SACCO Underwriting Gateway', () => {
  // Common test fixtures
  const defaultOfftakerAgreement: CooperativeOfftakerAgreement = {
    cooperativeId: 'coop_kilimanjaro_central',
    cooperativeName: 'Kilimanjaro Native Cooperative Union (KNCU)',
    hasActiveAgreement: true,
    contractVerifiedDate: '2026-01-15',
    deductionSettlementChannel: 'WET_MILL_PAYROLL',
  };

  const createMockScoreResult = (overrides?: Partial<AgroIdScoreResult>): AgroIdScoreResult => ({
    farmer_id: 'TZ-FARMER-8841',
    total_score: 780,
    tier: 'AAA',
    is_cold_start: false,
    breakdown: {
      delivery_stability_score: 190,
      tare_honesty_and_quality_score: 145,
      farm_capital_score: 48,
      repayment_discipline_score: 145,
      penalties: 0,
    },
    flags: [],
    max_credit_limit_tzs: 3_000_000,
    ...overrides,
  });

  // ==========================================================================
  // Section 1: Lender Registry & Loan Products
  // ==========================================================================
  describe('Lender Registry & Loan Product Configurations', () => {
    it('contains all required East African institutional lenders with valid policies', () => {
      const lenderKeys = Object.keys(LENDER_REGISTRY);
      expect(lenderKeys).toContain('mwanga_hakika');
      expect(lenderKeys).toContain('ushirika_sacco');
      expect(lenderKeys).toContain('crdb_agribusiness');
      expect(lenderKeys).toContain('stanbic_agri');

      for (const key of lenderKeys) {
        const lender = LENDER_REGISTRY[key];
        expect(lender.id).toBe(key);
        expect(lender.name).toBeTruthy();
        expect(lender.currency).toBe('TZS');
        expect(lender.policy.minAgroIdScore).toBeGreaterThanOrEqual(300);
        expect(lender.policy.maxTicketSizeTzs).toBeGreaterThan(0);
        expect(lender.policy.baseAprPercentage).toBeGreaterThan(0);
        expect(lender.policy.maxDprAllowed).toBe(0.3);
        expect(lender.allowedTenureMonths.min).toBeLessThanOrEqual(lender.allowedTenureMonths.max);
      }
    });

    it('retrieves lenders via getLenderProfile helper', () => {
      const ushirika = getLenderProfile('ushirika_sacco');
      expect(ushirika).toBeDefined();
      expect(ushirika?.institutionType).toBe('SACCO');
      expect(ushirika?.policy.minTier).toBe('C');

      const nonExistent = getLenderProfile('unknown_bank');
      expect(nonExistent).toBeUndefined();
    });

    it('contains all required loan product categories with proper tenure boundaries', () => {
      const products = [
        'SEASONAL_INPUTS',
        'DRIP_IRRIGATION',
        'SOLAR_WATER_PUMP',
        'EQUIPMENT_MECHANIZATION',
      ] as const;
      for (const prodKey of products) {
        const product = getLoanProduct(prodKey);
        expect(product).toBeDefined();
        expect(product.category).toBe(prodKey);
        expect(product.minAmountTzs).toBeGreaterThan(0);
        expect(product.maxAmountTzs).toBeGreaterThan(product.minAmountTzs);
        expect(product.purposeExamples.length).toBeGreaterThan(0);
      }

      // Check specific seasonal input tenure: 3-6 months
      expect(LOAN_PRODUCTS.SEASONAL_INPUTS.minTenureMonths).toBe(3);
      expect(LOAN_PRODUCTS.SEASONAL_INPUTS.maxTenureMonths).toBe(6);
      expect(LOAN_PRODUCTS.SEASONAL_INPUTS.repaymentStructure).toBe('HARVEST_BULLET_DEDUCTION');

      // Check equipment & irrigation tenure: 12-24 months
      expect(LOAN_PRODUCTS.DRIP_IRRIGATION.minTenureMonths).toBe(12);
      expect(LOAN_PRODUCTS.DRIP_IRRIGATION.maxTenureMonths).toBe(24);
      expect(LOAN_PRODUCTS.SOLAR_WATER_PUMP.minTenureMonths).toBe(12);
      expect(LOAN_PRODUCTS.SOLAR_WATER_PUMP.maxTenureMonths).toBe(24);
    });
  });

  // ==========================================================================
  // Section 2: Debt-to-Production Ratio (DPR) Evaluator
  // ==========================================================================
  describe('Debt-to-Production Ratio (DPR) Evaluator', () => {
    it('includes all 6 standard East African benchmark crops', () => {
      const expectedCrops = [
        'Coffee Arabica',
        'Maize',
        'Tea',
        'Irish Potato',
        'Tomato',
        'Sunflower',
      ] as const;

      for (const crop of expectedCrops) {
        const benchmark = getCropBenchmark(crop);
        expect(benchmark).toBeDefined();
        expect(benchmark.crop).toBe(crop);
        expect(benchmark.benchmarkYieldKgPerAcre).toBeGreaterThan(0);
        expect(benchmark.cooperativeFloorPriceTzsPerKg).toBeGreaterThan(0);
        expect(benchmark.harvestMonths.length).toBeGreaterThan(0);
      }
    });

    it('calculates projected gross revenue accurately for Coffee Arabica (2.0 acres)', () => {
      // 2.0 acres * 1,200 kg/acre * 2,500 TZS/kg = 6,000,000 TZS gross revenue
      // Max allowable debt (30%) = 1,800,000 TZS
      const result = evaluateDebtToProductionRatio(2.0, 'Coffee Arabica', 1_500_000);

      expect(result.verifiedAcreage).toBe(2.0);
      expect(result.projectedGrossRevenueTzs).toBe(6_000_000);
      expect(result.maxAllowableDebtTzs).toBe(1_800_000);
      expect(result.requestedLoanAmountTzs).toBe(1_500_000);
      expect(result.dprRatio).toBe(0.25);
      expect(result.isWithinDprLimit).toBe(true);
      expect(result.cappedLoanAmountTzs).toBe(1_500_000);
    });

    it('caps requested loan when DPR exceeds 30% limit', () => {
      // 1.5 acres Maize * 1,800 kg * 800 TZS = 2,160,000 TZS revenue
      // Max allowable debt (30%) = 648,000 TZS
      // Farmer requests 1,000,000 TZS (DPR = 46.3%)
      const result = evaluateDebtToProductionRatio(1.5, 'Maize', 1_000_000);

      expect(result.projectedGrossRevenueTzs).toBe(2_160_000);
      expect(result.maxAllowableDebtTzs).toBe(648_000);
      expect(result.isWithinDprLimit).toBe(false);
      expect(result.dprRatio).toBeCloseTo(0.463, 2);
      expect(result.cappedLoanAmountTzs).toBe(648_000);
    });

    it('supports custom floor price and yield overrides', () => {
      // Certified organic coffee: custom yield 1,500 kg, specialty floor price 3,500 TZS
      // 1.0 acre * 1,500 * 3,500 = 5,250,000 TZS revenue
      // 30% max allowable debt = 1,575,000 TZS
      const result = evaluateDebtToProductionRatio(1.0, 'Coffee Arabica', 1_200_000, 3_500, 1_500);

      expect(result.projectedGrossRevenueTzs).toBe(5_250_000);
      expect(result.maxAllowableDebtTzs).toBe(1_575_000);
      expect(result.isWithinDprLimit).toBe(true);
      expect(result.cappedLoanAmountTzs).toBe(1_200_000);
    });

    it('handles zero or negative acreage gracefully without NaN', () => {
      const result = evaluateDebtToProductionRatio(0, 'Maize', 500_000);
      expect(result.projectedGrossRevenueTzs).toBe(0);
      expect(result.maxAllowableDebtTzs).toBe(0);
      expect(result.isWithinDprLimit).toBe(false);
      expect(result.cappedLoanAmountTzs).toBe(0);
    });
  });

  // ==========================================================================
  // Section 3: Loan Pre-Qualification Underwriting (Approvals & Caps)
  // ==========================================================================
  describe('Loan Pre-Qualification Underwriting (Approvals & Capping)', () => {
    it('approves Tier AAA farmers for full ticket size when within DPR and tier limits', () => {
      const score = createMockScoreResult({
        total_score: 810,
        tier: 'AAA',
        max_credit_limit_tzs: 3_000_000,
      });

      const request: LoanApplicationRequest = {
        farmerId: 'TZ-FARMER-AAA-01',
        scoreResult: score,
        productCategory: 'SEASONAL_INPUTS',
        requestedAmountTzs: 1_500_000,
        tenureMonths: 6,
        crop: 'Coffee Arabica',
        verifiedAcreage: 2.5, // 2.5 * 1200 * 2500 = 7.5M revenue, 30% cap = 2.25M
        cooperativeAgreement: defaultOfftakerAgreement,
        lenderId: 'mwanga_hakika',
      };

      const result = underwriteLoanApplication(request);

      expect(result.decision).toBe('APPROVED');
      expect(result.approvedAmountTzs).toBe(1_500_000);
      expect(result.requestedAmountTzs).toBe(1_500_000);
      // Base APR for Mwanga Hakika is 16.0%, Tier AAA gets -1.0% discount = 15.0%
      expect(result.appliedAprPercentage).toBe(15.0);
      expect(result.repaymentSchedule).toBeDefined();
      expect(result.creditPassportToken).toBeDefined();
      expect(result.decisionReasons[0]).toMatch(/Loan approved for full requested ticket size/);
    });

    it('approves Tier AA farmers with baseline interest rate (0% risk margin)', () => {
      const score = createMockScoreResult({
        total_score: 710,
        tier: 'AA',
        max_credit_limit_tzs: 1_800_000,
      });

      const request: LoanApplicationRequest = {
        farmerId: 'TZ-FARMER-AA-02',
        scoreResult: score,
        productCategory: 'SEASONAL_INPUTS',
        requestedAmountTzs: 1_200_000,
        tenureMonths: 5,
        crop: 'Coffee Arabica',
        verifiedAcreage: 2.0, // 6M revenue, 30% cap = 1.8M
        cooperativeAgreement: defaultOfftakerAgreement,
        lenderId: 'mwanga_hakika',
      };

      const result = underwriteLoanApplication(request);

      expect(result.decision).toBe('APPROVED');
      expect(result.approvedAmountTzs).toBe(1_200_000);
      expect(result.appliedAprPercentage).toBe(16.0); // Exactly base APR
    });

    it('caps loan when requested amount exceeds 30% DPR limit', () => {
      const score = createMockScoreResult({
        total_score: 760,
        tier: 'AAA',
        max_credit_limit_tzs: 3_000_000,
      });

      // 1.0 acre of Maize: 1.0 * 1800 * 800 = 1,440,000 TZS revenue
      // Max DPR cap (30%) = 432,000 TZS
      // Farmer requests 1,000,000 TZS
      const request: LoanApplicationRequest = {
        farmerId: 'TZ-FARMER-DPR-CAP',
        scoreResult: score,
        productCategory: 'SEASONAL_INPUTS',
        requestedAmountTzs: 1_000_000,
        tenureMonths: 6,
        crop: 'Maize',
        verifiedAcreage: 1.0,
        cooperativeAgreement: defaultOfftakerAgreement,
        lenderId: 'mwanga_hakika',
      };

      const result = underwriteLoanApplication(request);

      expect(result.decision).toBe('APPROVED_CAPPED');
      expect(result.approvedAmountTzs).toBe(432_000); // Capped to 30% DPR
      expect(
        result.decisionReasons.some((r) => r.includes('exceeds 30% Debt-to-Production Ratio'))
      ).toBe(true);
    });

    it('caps loan when requested amount exceeds Tier maximum credit limit', () => {
      const score = createMockScoreResult({
        total_score: 540,
        tier: 'B',
        max_credit_limit_tzs: 500_000, // Tier B maximum limit is 500k
      });

      // Large acreage with plenty of DPR runway: 4.0 acres Coffee = 12M revenue, DPR cap = 3.6M
      // Farmer requests 1,200,000 TZS
      const request: LoanApplicationRequest = {
        farmerId: 'TZ-FARMER-TIER-CAP',
        scoreResult: score,
        productCategory: 'SEASONAL_INPUTS',
        requestedAmountTzs: 1_200_000,
        tenureMonths: 6,
        crop: 'Coffee Arabica',
        verifiedAcreage: 4.0,
        cooperativeAgreement: defaultOfftakerAgreement,
        lenderId: 'mwanga_hakika',
      };

      const result = underwriteLoanApplication(request);

      expect(result.decision).toBe('APPROVED_CAPPED');
      expect(result.approvedAmountTzs).toBe(500_000); // Capped by Tier B limit
      expect(
        result.decisionReasons.some((r) =>
          r.includes('exceeds PlotBadge Tier B maximum credit limit')
        )
      ).toBe(true);
      // Tier B gets +3.0% risk adjustment: 16.0% + 3.0% = 19.0%
      expect(result.appliedAprPercentage).toBe(19.0);
    });

    it('caps loan when requested amount exceeds lender institutional ticket limit', () => {
      const score = createMockScoreResult({
        total_score: 830,
        tier: 'AAA',
        max_credit_limit_tzs: 15_000_000,
      });

      // Ushirika SACCO maximum ticket size is 2,500,000 TZS
      // Farmer requests 3,000,000 TZS
      const request: LoanApplicationRequest = {
        farmerId: 'TZ-FARMER-LENDER-CAP',
        scoreResult: score,
        productCategory: 'SEASONAL_INPUTS',
        requestedAmountTzs: 3_000_000,
        tenureMonths: 6,
        crop: 'Coffee Arabica',
        verifiedAcreage: 5.0,
        cooperativeAgreement: defaultOfftakerAgreement,
        lenderId: 'ushirika_sacco',
      };

      const result = underwriteLoanApplication(request);

      expect(result.decision).toBe('APPROVED_CAPPED');
      expect(result.approvedAmountTzs).toBe(2_500_000); // Capped by Ushirika SACCO max ticket size
      expect(
        result.decisionReasons.some((r) =>
          r.includes("exceeds lender's institutional max ticket size")
        )
      ).toBe(true);
    });
  });

  // ==========================================================================
  // Section 4: Loan Pre-Qualification Underwriting (Declines & Referrals)
  // ==========================================================================
  describe('Loan Pre-Qualification Underwriting (Declines & Referrals)', () => {
    it('declines Tier D farmers immediately', () => {
      const score = createMockScoreResult({
        total_score: 360,
        tier: 'D',
        max_credit_limit_tzs: 0,
      });

      const request: LoanApplicationRequest = {
        farmerId: 'TZ-FARMER-TIER-D',
        scoreResult: score,
        productCategory: 'SEASONAL_INPUTS',
        requestedAmountTzs: 500_000,
        tenureMonths: 6,
        crop: 'Coffee Arabica',
        verifiedAcreage: 2.0,
        cooperativeAgreement: defaultOfftakerAgreement,
      };

      const result = underwriteLoanApplication(request);

      expect(result.decision).toBe('DECLINED');
      expect(result.approvedAmountTzs).toBe(0);
      expect(result.decisionReasons[0]).toMatch(/DECLINED: Tier D rating/);
      expect(result.repaymentSchedule).toBeUndefined();
    });

    it('declines farmers with HISTORICAL_DEFAULT_PENALTY flag', () => {
      const score = createMockScoreResult({
        flags: ['HISTORICAL_DEFAULT_PENALTY'],
        breakdown: {
          delivery_stability_score: 150,
          tare_honesty_and_quality_score: 120,
          farm_capital_score: 30,
          repayment_discipline_score: 50,
          penalties: 150,
        },
      });

      const request: LoanApplicationRequest = {
        farmerId: 'TZ-FARMER-DEFAULT',
        scoreResult: score,
        productCategory: 'SEASONAL_INPUTS',
        requestedAmountTzs: 300_000,
        tenureMonths: 6,
        crop: 'Coffee Arabica',
        verifiedAcreage: 1.5,
        cooperativeAgreement: defaultOfftakerAgreement,
      };

      const result = underwriteLoanApplication(request);

      expect(result.decision).toBe('DECLINED');
      expect(result.approvedAmountTzs).toBe(0);
      expect(result.decisionReasons.some((r) => r.includes('Active default penalty'))).toBe(true);
    });

    it('declines farmers with ACTIVE_OVERDUE_BALANCE flag', () => {
      const score = createMockScoreResult({
        flags: ['ACTIVE_OVERDUE_BALANCE'],
        breakdown: {
          delivery_stability_score: 150,
          tare_honesty_and_quality_score: 120,
          farm_capital_score: 30,
          repayment_discipline_score: 50,
          penalties: 50,
        },
      });

      const request: LoanApplicationRequest = {
        farmerId: 'TZ-FARMER-OVERDUE',
        scoreResult: score,
        productCategory: 'SEASONAL_INPUTS',
        requestedAmountTzs: 300_000,
        tenureMonths: 6,
        crop: 'Coffee Arabica',
        verifiedAcreage: 1.5,
        cooperativeAgreement: defaultOfftakerAgreement,
      };

      const result = underwriteLoanApplication(request);

      expect(result.decision).toBe('DECLINED');
      expect(result.approvedAmountTzs).toBe(0);
    });

    it('declines when farmer tier is below lender risk policy minimum tier', () => {
      // Tier B farmer applying to CRDB Agribusiness (requires minTier: 'A', score 580+)
      const score = createMockScoreResult({
        total_score: 540,
        tier: 'B',
        max_credit_limit_tzs: 500_000,
      });

      const request: LoanApplicationRequest = {
        farmerId: 'TZ-FARMER-CRDB-REJECT',
        scoreResult: score,
        productCategory: 'SEASONAL_INPUTS',
        requestedAmountTzs: 400_000,
        tenureMonths: 6,
        crop: 'Coffee Arabica',
        verifiedAcreage: 2.0,
        cooperativeAgreement: defaultOfftakerAgreement,
        lenderId: 'crdb_agribusiness',
      };

      const result = underwriteLoanApplication(request);

      expect(result.decision).toBe('DECLINED');
      expect(
        result.decisionReasons.some((r) =>
          r.includes("does not meet lender's minimum risk threshold")
        )
      ).toBe(true);
    });

    it('declines when cooperative off-taker deduction agreement is inactive', () => {
      const score = createMockScoreResult({
        total_score: 750,
        tier: 'AAA',
      });

      const inactiveAgreement: CooperativeOfftakerAgreement = {
        ...defaultOfftakerAgreement,
        hasActiveAgreement: false,
      };

      const request: LoanApplicationRequest = {
        farmerId: 'TZ-FARMER-NO-AGREEMENT',
        scoreResult: score,
        productCategory: 'SEASONAL_INPUTS',
        requestedAmountTzs: 500_000,
        tenureMonths: 6,
        crop: 'Coffee Arabica',
        verifiedAcreage: 2.0,
        cooperativeAgreement: inactiveAgreement,
        lenderId: 'mwanga_hakika',
      };

      const result = underwriteLoanApplication(request);

      expect(result.decision).toBe('DECLINED');
      expect(
        result.decisionReasons.some((r) =>
          r.includes('Missing active cooperative off-taker deduction agreement')
        )
      ).toBe(true);
    });

    it('declines when capped amount is below product minimum ticket size', () => {
      const score = createMockScoreResult({
        total_score: 600,
        tier: 'A',
        max_credit_limit_tzs: 1_000_000,
      });

      // 0.05 acre of sunflower: 0.05 * 1000 * 1100 = 55,000 TZS revenue
      // 30% DPR cap = 16,500 TZS. Seasonal inputs minimum ticket is 100,000 TZS
      const request: LoanApplicationRequest = {
        farmerId: 'TZ-FARMER-TOO-SMALL',
        scoreResult: score,
        productCategory: 'SEASONAL_INPUTS',
        requestedAmountTzs: 200_000,
        tenureMonths: 6,
        crop: 'Sunflower',
        verifiedAcreage: 0.05,
        cooperativeAgreement: defaultOfftakerAgreement,
      };

      const result = underwriteLoanApplication(request);

      expect(result.decision).toBe('DECLINED');
      expect(
        result.decisionReasons.some((r) => r.includes('below minimum product ticket size'))
      ).toBe(true);
    });

    it('refers cold-start applicants for manual SACCO loan officer inspection', () => {
      const coldStartScore = createMockScoreResult({
        total_score: 460,
        tier: 'C',
        is_cold_start: true,
        flags: ['COLD_START'],
        max_credit_limit_tzs: 250_000,
      });

      const request: LoanApplicationRequest = {
        farmerId: 'TZ-FARMER-COLD',
        scoreResult: coldStartScore,
        productCategory: 'SEASONAL_INPUTS',
        requestedAmountTzs: 200_000,
        tenureMonths: 3,
        crop: 'Coffee Arabica',
        verifiedAcreage: 1.0,
        cooperativeAgreement: defaultOfftakerAgreement,
        lenderId: 'ushirika_sacco', // Ushirika accepts Tier C
      };

      const result = underwriteLoanApplication(request);

      expect(result.decision).toBe('REFERRED');
      expect(result.approvedAmountTzs).toBe(0);
      expect(
        result.decisionReasons.some((r) => r.includes('First-time cold start applicant'))
      ).toBe(true);
    });

    it('refers applicants flagged with TARE_FRAUD_ANOMALY for weighing log audit', () => {
      const score = createMockScoreResult({
        flags: ['TARE_FRAUD_ANOMALY'],
      });

      const request: LoanApplicationRequest = {
        farmerId: 'TZ-FARMER-TARE-FLAG',
        scoreResult: score,
        productCategory: 'SEASONAL_INPUTS',
        requestedAmountTzs: 500_000,
        tenureMonths: 6,
        crop: 'Coffee Arabica',
        verifiedAcreage: 2.0,
        cooperativeAgreement: defaultOfftakerAgreement,
      };

      const result = underwriteLoanApplication(request);

      expect(result.decision).toBe('REFERRED');
      expect(result.decisionReasons.some((r) => r.includes('Tare fraud anomaly flagged'))).toBe(
        true
      );
    });

    it('refers applicants with unverified acreage (<= 0)', () => {
      const score = createMockScoreResult({
        total_score: 750,
        tier: 'AAA',
      });

      const request: LoanApplicationRequest = {
        farmerId: 'TZ-FARMER-UNVERIFIED-ACREAGE',
        scoreResult: score,
        productCategory: 'SEASONAL_INPUTS',
        requestedAmountTzs: 500_000,
        tenureMonths: 6,
        crop: 'Coffee Arabica',
        verifiedAcreage: 0,
        cooperativeAgreement: defaultOfftakerAgreement,
      };

      const result = underwriteLoanApplication(request);

      expect(result.decision).toBe('REFERRED');
      expect(result.decisionReasons.some((r) => r.includes('acreage is unverified'))).toBe(true);
    });
  });

  // ==========================================================================
  // Section 5: Tier Risk Adjustments & APR Pricing
  // ==========================================================================
  describe('Risk-Adjusted Interest Rates Across Tiers', () => {
    it('applies correct risk margins for Mwanga Hakika across all tiers', () => {
      const testCases: { tier: 'AAA' | 'AA' | 'A' | 'B'; expectedApr: number }[] = [
        { tier: 'AAA', expectedApr: 15.0 }, // 16.0 - 1.0
        { tier: 'AA', expectedApr: 16.0 }, // 16.0 + 0.0
        { tier: 'A', expectedApr: 17.5 }, // 16.0 + 1.5
        { tier: 'B', expectedApr: 19.0 }, // 16.0 + 3.0
      ];

      for (const tc of testCases) {
        const score = createMockScoreResult({
          tier: tc.tier,
          total_score:
            tc.tier === 'AAA' ? 780 : tc.tier === 'AA' ? 700 : tc.tier === 'A' ? 620 : 540,
          max_credit_limit_tzs: 3_000_000,
        });

        const req: LoanApplicationRequest = {
          farmerId: `TZ-FARMER-${tc.tier}`,
          scoreResult: score,
          productCategory: 'SEASONAL_INPUTS',
          requestedAmountTzs: 300_000,
          tenureMonths: 6,
          crop: 'Coffee Arabica',
          verifiedAcreage: 3.0,
          cooperativeAgreement: defaultOfftakerAgreement,
          lenderId: 'mwanga_hakika',
        };

        const res = underwriteLoanApplication(req);
        expect(res.decision).toBe('APPROVED');
        expect(res.appliedAprPercentage).toBe(tc.expectedApr);
      }
    });

    it('respects Ushirika SACCO concessional APR rates', () => {
      const score = createMockScoreResult({
        tier: 'C',
        total_score: 440,
        max_credit_limit_tzs: 250_000,
      });

      const req: LoanApplicationRequest = {
        farmerId: 'TZ-FARMER-SACCO-C',
        scoreResult: score,
        productCategory: 'SEASONAL_INPUTS',
        requestedAmountTzs: 200_000,
        tenureMonths: 6,
        crop: 'Coffee Arabica',
        verifiedAcreage: 2.0,
        cooperativeAgreement: defaultOfftakerAgreement,
        lenderId: 'ushirika_sacco',
      };

      const res = underwriteLoanApplication(req);
      expect(res.decision).toBe('APPROVED');
      // Ushirika SACCO base is 12.0%, Tier C adjustment is +3.5% = 15.5%
      expect(res.appliedAprPercentage).toBe(15.5);
    });
  });

  // ==========================================================================
  // Section 6: Off-taker Seasonal Repayment Schedules
  // ==========================================================================
  describe('Off-taker Seasonal Repayment Schedule Generation', () => {
    it('generates seasonal bullet repayment schedule for 6-month input loan', () => {
      // 1,000,000 TZS principal, 6 months, 16.0% APR, 1.5% processing fee
      const schedule = generateRepaymentSchedule(1_000_000, 6, 16.0, 1.5, 'SEASONAL_INPUTS');

      expect(schedule.tenureMonths).toBe(6);
      expect(schedule.gracePeriodMonths).toBe(4);
      expect(schedule.activeHarvestDeductionMonths).toBe(2);
      expect(schedule.totalPrincipalTzs).toBe(1_000_000);

      // Interest: 1,000,000 * 0.16 * (6 / 12) = 80,000 TZS
      expect(schedule.totalInterestTzs).toBe(80_000);
      expect(schedule.processingFeeTzs).toBe(15_000);
      expect(schedule.totalRepaymentTzs).toBe(1_080_000);
      expect(schedule.installments).toHaveLength(6);

      // Months 1-4: Vegetative Grace (0 TZS deduction)
      for (let m = 1; m <= 4; m++) {
        const inst = schedule.installments[m - 1];
        expect(inst.month).toBe(m);
        expect(inst.type).toBe('VEGETATIVE_GRACE');
        expect(inst.scheduledDeductionTzs).toBe(0);
        expect(inst.principalDeductionTzs).toBe(0);
        expect(inst.interestDeductionTzs).toBe(0);
        expect(inst.remainingBalanceTzs).toBe(1_000_000);
      }

      // Months 5-6: Peak Harvest Deductions (50% each month)
      const inst5 = schedule.installments[4];
      const inst6 = schedule.installments[5];

      expect(inst5.type).toBe('HARVEST_DEDUCTION');
      expect(inst6.type).toBe('HARVEST_DEDUCTION');

      expect(inst5.principalDeductionTzs).toBe(500_000);
      expect(inst5.interestDeductionTzs).toBe(40_000);
      expect(inst5.scheduledDeductionTzs).toBe(540_000);
      expect(inst5.remainingBalanceTzs).toBe(500_000);

      expect(inst6.principalDeductionTzs).toBe(500_000);
      expect(inst6.interestDeductionTzs).toBe(40_000);
      expect(inst6.scheduledDeductionTzs).toBe(540_000);
      expect(inst6.remainingBalanceTzs).toBe(0);

      // Principal + interest sum verification
      const sumPrincipal = schedule.installments.reduce(
        (acc, i) => acc + i.principalDeductionTzs,
        0
      );
      const sumInterest = schedule.installments.reduce((acc, i) => acc + i.interestDeductionTzs, 0);
      expect(sumPrincipal).toBe(schedule.totalPrincipalTzs);
      expect(sumInterest).toBe(schedule.totalInterestTzs);
    });

    it('generates 3-month seasonal input schedule with single final bullet harvest deduction', () => {
      const schedule = generateRepaymentSchedule(600_000, 3, 14.0, 1.0, 'SEASONAL_INPUTS');
      expect(schedule.tenureMonths).toBe(3);
      expect(schedule.gracePeriodMonths).toBe(2);
      expect(schedule.activeHarvestDeductionMonths).toBe(1);

      expect(schedule.installments[0].type).toBe('VEGETATIVE_GRACE');
      expect(schedule.installments[1].type).toBe('VEGETATIVE_GRACE');
      expect(schedule.installments[2].type).toBe('HARVEST_DEDUCTION');
      expect(schedule.installments[2].remainingBalanceTzs).toBe(0);
    });

    it('generates biannual harvest deduction schedule for 12-month irrigation equipment', () => {
      // 3,000,000 TZS, 12 months, 15.0% APR
      const schedule = generateRepaymentSchedule(3_000_000, 12, 15.0, 2.0, 'DRIP_IRRIGATION');

      expect(schedule.tenureMonths).toBe(12);
      expect(schedule.activeHarvestDeductionMonths).toBe(2); // Months 6 and 12
      expect(schedule.installments).toHaveLength(12);

      // Month 6 and Month 12 should be harvest deductions
      expect(schedule.installments[5].type).toBe('HARVEST_DEDUCTION');
      expect(schedule.installments[11].type).toBe('HARVEST_DEDUCTION');

      // Month 1 to 5 should be grace
      for (let m = 0; m < 5; m++) {
        expect(schedule.installments[m].type).toBe('VEGETATIVE_GRACE');
      }

      expect(schedule.installments[11].remainingBalanceTzs).toBe(0);
    });

    it('handles zero or negative loan amounts cleanly', () => {
      const schedule = generateRepaymentSchedule(0, 6, 16.0, 1.5);
      expect(schedule.totalRepaymentTzs).toBe(0);
      expect(schedule.installments).toHaveLength(0);
    });
  });

  // ==========================================================================
  // Section 7: Tamper-Evident Credit Passport Token (SHA-256)
  // ==========================================================================
  describe('Tamper-Evident Credit Passport Token (SHA-256)', () => {
    const fixedIssuance = 1773000000000;

    it('generates a valid Credit Passport Token with 90-day expiry and SHA-256 hash', () => {
      const token = generateCreditPassportToken(
        'TZ-FARMER-9001',
        'coop_moshi_rural',
        790,
        'AAA',
        3_000_000,
        2.5,
        fixedIssuance
      );

      expect(token.farmerId).toBe('TZ-FARMER-9001');
      expect(token.cooperativeId).toBe('coop_moshi_rural');
      expect(token.agroIdScore).toBe(790);
      expect(token.creditTier).toBe('AAA');
      expect(token.maxCreditLimitTzs).toBe(3_000_000);
      expect(token.verifiedAcreage).toBe(2.5);
      expect(token.issuanceTimestamp).toBe(fixedIssuance);
      // 90 days in ms = 90 * 24 * 60 * 60 * 1000 = 7,776,000,000 ms
      expect(token.expiryTimestamp).toBe(fixedIssuance + 7_776_000_000);
      expect(token.integrityHash).toMatch(/^[a-f0-9]{64}$/);
      expect(token.tokenString).toBeTruthy();
    });

    it('verifies untampered token successfully', () => {
      const token = generateCreditPassportToken(
        'TZ-FARMER-9002',
        'coop_mbeya_highlands',
        680,
        'AA',
        1_800_000,
        3.0,
        fixedIssuance
      );

      const verification = verifyCreditPassportToken(token, {
        currentTimeMs: fixedIssuance + 1000,
      });

      expect(verification.isValid).toBe(true);
      expect(verification.isExpired).toBe(false);
      expect(verification.isTampered).toBe(false);
      expect(verification.reason).toBe('VALID');
      expect(verification.payload?.farmerId).toBe('TZ-FARMER-9002');
    });

    it('verifies serialized token string (base64url) identically', () => {
      const token = generateCreditPassportToken(
        'TZ-FARMER-9003',
        'coop_arusha_east',
        750,
        'AAA',
        3_000_000,
        2.0,
        fixedIssuance
      );

      const verification = verifyCreditPassportToken(token.tokenString, {
        currentTimeMs: fixedIssuance + 1000,
      });

      expect(verification.isValid).toBe(true);
      expect(verification.reason).toBe('VALID');
      expect(verification.payload?.agroIdScore).toBe(750);
    });

    it('detects tampering when PlotBadge score is artificially modified', () => {
      const token = generateCreditPassportToken(
        'TZ-FARMER-9004',
        'coop_tarime',
        520,
        'B',
        500_000,
        1.5,
        fixedIssuance
      );

      // Malicious actor modifies score to 820 without recalculating hash
      const tamperedToken = {
        ...token,
        agroIdScore: 820,
      };

      const verification = verifyCreditPassportToken(tamperedToken, {
        currentTimeMs: fixedIssuance + 1000,
      });

      expect(verification.isValid).toBe(false);
      expect(verification.isTampered).toBe(true);
      expect(verification.reason).toBe('TAMPER_DETECTED');
    });

    it('detects tampering when verified acreage is modified', () => {
      const token = generateCreditPassportToken(
        'TZ-FARMER-9005',
        'coop_bukoba',
        620,
        'A',
        1_000_000,
        1.0,
        fixedIssuance
      );

      // Malicious actor modifies acreage from 1.0 to 10.0
      const tamperedToken = {
        ...token,
        verifiedAcreage: 10.0,
      };

      const verification = verifyCreditPassportToken(tamperedToken, {
        currentTimeMs: fixedIssuance + 1000,
      });

      expect(verification.isValid).toBe(false);
      expect(verification.isTampered).toBe(true);
      expect(verification.reason).toBe('TAMPER_DETECTED');
    });

    it('detects tampering when credit limit is modified', () => {
      const token = generateCreditPassportToken(
        'TZ-FARMER-9006',
        'coop_mbozi',
        640,
        'A',
        1_000_000,
        1.5,
        fixedIssuance
      );

      const tamperedToken = {
        ...token,
        maxCreditLimitTzs: 10_000_000,
      };

      const verification = verifyCreditPassportToken(tamperedToken, {
        currentTimeMs: fixedIssuance + 1000,
      });

      expect(verification.isValid).toBe(false);
      expect(verification.isTampered).toBe(true);
      expect(verification.reason).toBe('TAMPER_DETECTED');
    });

    it('detects tampering when farmerId is substituted', () => {
      const token = generateCreditPassportToken(
        'TZ-FARMER-9007',
        'coop_karatu',
        750,
        'AAA',
        3_000_000,
        2.0,
        fixedIssuance
      );

      const tamperedToken = {
        ...token,
        farmerId: 'TZ-FARMER-IMPOSTER',
      };

      const verification = verifyCreditPassportToken(tamperedToken, {
        currentTimeMs: fixedIssuance + 1000,
      });

      expect(verification.isValid).toBe(false);
      expect(verification.isTampered).toBe(true);
      expect(verification.reason).toBe('TAMPER_DETECTED');
    });

    it('detects expired token past 90 days', () => {
      const token = generateCreditPassportToken(
        'TZ-FARMER-9008',
        'coop_kilimanjaro',
        780,
        'AAA',
        3_000_000,
        2.0,
        fixedIssuance
      );

      // Verify at 91 days after issuance
      const ninetyOneDaysMs = 91 * 24 * 60 * 60 * 1000;
      const verification = verifyCreditPassportToken(token, {
        currentTimeMs: fixedIssuance + ninetyOneDaysMs,
      });

      expect(verification.isValid).toBe(false);
      expect(verification.isExpired).toBe(true);
      expect(verification.isTampered).toBe(false);
      expect(verification.reason).toBe('EXPIRED');
    });

    it('handles corrupted or non-JSON token string as MALFORMED_TOKEN', () => {
      const malformedVerification = verifyCreditPassportToken('not-a-valid-base64-payload!@#$');
      expect(malformedVerification.isValid).toBe(false);
      expect(malformedVerification.reason).toBe('MALFORMED_TOKEN');
    });

    it('computes deterministic canonical passport string and SHA-256 hash', () => {
      const payload = {
        farmerId: 'TZ-FARMER-TEST',
        cooperativeId: 'coop_001',
        agroIdScore: 750,
        creditTier: 'AAA' as const,
        maxCreditLimitTzs: 3_000_000,
        verifiedAcreage: 2.0,
        issuanceTimestamp: 1000000,
        expiryTimestamp: 2000000,
      };

      const canonical1 = buildCanonicalPassportString(payload);
      const canonical2 = buildCanonicalPassportString(payload);
      expect(canonical1).toBe(canonical2);

      const hash1 = computePassportIntegrityHash(payload);
      const hash2 = computePassportIntegrityHash(payload);
      expect(hash1).toBe(hash2);
      expect(hash1).toHaveLength(64);
    });
  });
});
