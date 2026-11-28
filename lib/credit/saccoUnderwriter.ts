/**
 * KILIMO AI — Open Banking Agro-ID Credit Passport & SACCO Underwriting Gateway
 *
 * Implements deterministic credit evaluation for East African smallholder farmers
 * under Proposal 3 & Section 3 of CEO Expansion Plan.
 *
 * Key Pillars:
 * 1. SACCO & Commercial Lender Profile Registry (LENDER_REGISTRY) with risk appetites
 * 2. Agricultural Loan Product Configurations (LOAN_PRODUCTS) with seasonal terms
 * 3. Debt-to-Production Ratio (DPR) Evaluator against regional agronomic benchmarks
 * 4. 60-Second Deterministic Loan Underwriting with off-taker harvest deduction schedules
 * 5. Tamper-Evident SHA-256 Sealed Agro-ID Credit Passport Token generation & verification
 */

import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import type { CreditRatingTier, AgroIdScoreResult } from '../agroid/scoreEngine';

// ============================================================================
// 1. Lender Registry & Risk Appetite Policies
// ============================================================================

export type InstitutionType = 'COMMERCIAL_BANK' | 'SACCO' | 'MICROFINANCE' | 'DEVELOPMENT_BANK';

export interface LenderRiskPolicy {
  /** Minimum Agro-ID credit tier accepted by this institution */
  minTier: CreditRatingTier;
  /** Minimum numerical Agro-ID score accepted (300-850) */
  minAgroIdScore: number;
  /** Maximum loan ticket size in Tanzanian Shillings (TZS) */
  maxTicketSizeTzs: number;
  /** Baseline APR interest rate for benchmark Tier AA farmers (%) */
  baseAprPercentage: number;
  /** Processing / administrative origination fee percentage (%) */
  processingFeePercentage: number;
  /** Maximum allowable Debt-to-Production Ratio (e.g. 0.30 = 30%) */
  maxDprAllowed: number;
  /** Whether the institution strictly mandates a verified cooperative off-taker contract */
  requiresCooperativeOfftaker: boolean;
  /** Risk margin adjustments to base APR by credit tier (percentage points delta) */
  tierRiskAdjustments: Record<CreditRatingTier, number>;
}

export interface LenderProfile {
  id: string;
  name: string;
  shortName: string;
  institutionType: InstitutionType;
  country: string;
  currency: 'TZS';
  supportedProducts: LoanProductCategory[];
  allowedTenureMonths: { min: number; max: number };
  policy: LenderRiskPolicy;
  contactEmail?: string;
}

export const LENDER_REGISTRY: Record<string, LenderProfile> = {
  mwanga_hakika: {
    id: 'mwanga_hakika',
    name: 'Mwanga Hakika Bank - Kilimo Window',
    shortName: 'Mwanga Hakika',
    institutionType: 'COMMERCIAL_BANK',
    country: 'Tanzania',
    currency: 'TZS',
    supportedProducts: [
      'SEASONAL_INPUTS',
      'DRIP_IRRIGATION',
      'SOLAR_WATER_PUMP',
      'EQUIPMENT_MECHANIZATION',
    ],
    allowedTenureMonths: { min: 3, max: 24 },
    policy: {
      minTier: 'B',
      minAgroIdScore: 500,
      maxTicketSizeTzs: 5_000_000,
      baseAprPercentage: 16.0,
      processingFeePercentage: 1.5,
      maxDprAllowed: 0.3,
      requiresCooperativeOfftaker: true,
      tierRiskAdjustments: {
        AAA: -1.0, // 15.0%
        AA: 0.0, // 16.0%
        A: 1.5, // 17.5%
        B: 3.0, // 19.0%
        C: 5.0, // 21.0%
        D: 10.0,
      },
    },
  },
  ushirika_sacco: {
    id: 'ushirika_sacco',
    name: 'Ushirika Coffee SACCO',
    shortName: 'Ushirika SACCO',
    institutionType: 'SACCO',
    country: 'Tanzania',
    currency: 'TZS',
    supportedProducts: ['SEASONAL_INPUTS', 'DRIP_IRRIGATION'],
    allowedTenureMonths: { min: 3, max: 12 },
    policy: {
      minTier: 'C',
      minAgroIdScore: 400,
      maxTicketSizeTzs: 2_500_000,
      baseAprPercentage: 12.0, // Concessional community cooperative SACCO APR
      processingFeePercentage: 1.0,
      maxDprAllowed: 0.3,
      requiresCooperativeOfftaker: true,
      tierRiskAdjustments: {
        AAA: -1.0, // 11.0%
        AA: 0.0, // 12.0%
        A: 1.0, // 13.0%
        B: 2.0, // 14.0%
        C: 3.5, // 15.5%
        D: 8.0,
      },
    },
  },
  crdb_agribusiness: {
    id: 'crdb_agribusiness',
    name: 'CRDB Bank Agribusiness',
    shortName: 'CRDB Agribusiness',
    institutionType: 'COMMERCIAL_BANK',
    country: 'Tanzania',
    currency: 'TZS',
    supportedProducts: [
      'SEASONAL_INPUTS',
      'DRIP_IRRIGATION',
      'SOLAR_WATER_PUMP',
      'EQUIPMENT_MECHANIZATION',
    ],
    allowedTenureMonths: { min: 3, max: 24 },
    policy: {
      minTier: 'A',
      minAgroIdScore: 580,
      maxTicketSizeTzs: 10_000_000,
      baseAprPercentage: 14.5,
      processingFeePercentage: 2.0,
      maxDprAllowed: 0.3,
      requiresCooperativeOfftaker: true,
      tierRiskAdjustments: {
        AAA: -1.0, // 13.5%
        AA: 0.0, // 14.5%
        A: 1.5, // 16.0%
        B: 3.0, // 17.5%
        C: 5.0, // 19.5%
        D: 10.0,
      },
    },
  },
  stanbic_agri: {
    id: 'stanbic_agri',
    name: 'Stanbic Agri-Input Financing',
    shortName: 'Stanbic Agri',
    institutionType: 'COMMERCIAL_BANK',
    country: 'Tanzania',
    currency: 'TZS',
    supportedProducts: ['SEASONAL_INPUTS', 'SOLAR_WATER_PUMP', 'EQUIPMENT_MECHANIZATION'],
    allowedTenureMonths: { min: 3, max: 24 },
    policy: {
      minTier: 'AA',
      minAgroIdScore: 670,
      maxTicketSizeTzs: 15_000_000,
      baseAprPercentage: 13.5,
      processingFeePercentage: 1.75,
      maxDprAllowed: 0.3,
      requiresCooperativeOfftaker: true,
      tierRiskAdjustments: {
        AAA: -0.75, // 12.75%
        AA: 0.0, // 13.5%
        A: 1.5, // 15.0%
        B: 3.0, // 16.5%
        C: 5.0, // 18.5%
        D: 10.0,
      },
    },
  },
};

export function getLenderProfile(lenderId: string): LenderProfile | undefined {
  return LENDER_REGISTRY[lenderId];
}

// ============================================================================
// 2. Loan Product Configurations
// ============================================================================

export type LoanProductCategory =
  | 'SEASONAL_INPUTS'
  | 'DRIP_IRRIGATION'
  | 'SOLAR_WATER_PUMP'
  | 'EQUIPMENT_MECHANIZATION';

export type RepaymentStructure =
  | 'HARVEST_BULLET_DEDUCTION'
  | 'BIANNUAL_HARVEST_SPLIT'
  | 'MONTHLY_WITH_HARVEST_BALLOON';

export interface LoanProductConfig {
  category: LoanProductCategory;
  name: string;
  nameSw: string;
  description: string;
  minTenureMonths: number;
  maxTenureMonths: number;
  minAmountTzs: number;
  maxAmountTzs: number;
  repaymentStructure: RepaymentStructure;
  requiresCooperativeOfftaker: boolean;
  purposeExamples: string[];
}

export const LOAN_PRODUCTS: Record<LoanProductCategory, LoanProductConfig> = {
  SEASONAL_INPUTS: {
    category: 'SEASONAL_INPUTS',
    name: 'Seasonal Crop Inputs (Fertilizer, Seed & Agro-Chemicals)',
    nameSw: 'Pembejeo za Msimu (Mbolea, Mbegu na Viuatilifu)',
    description:
      'Short-term seasonal input financing settled via cooperative wet mill or grain delivery harvest deductions.',
    minTenureMonths: 3,
    maxTenureMonths: 6,
    minAmountTzs: 100_000,
    maxAmountTzs: 3_000_000,
    repaymentStructure: 'HARVEST_BULLET_DEDUCTION',
    requiresCooperativeOfftaker: true,
    purposeExamples: [
      'CAN/DAP fertilizer bags',
      'Hybrid certified coffee/maize seed',
      'Bio-pesticides & fungicides',
    ],
  },
  DRIP_IRRIGATION: {
    category: 'DRIP_IRRIGATION',
    name: 'Drip Irrigation Infrastructure Kit',
    nameSw: 'Vifaa vya Umwagiliaji wa Matone',
    description:
      'Gravity-fed or low-pressure drip irrigation kits designed for 0.5 to 2.0 acre smallholder parcels.',
    minTenureMonths: 12,
    maxTenureMonths: 24,
    minAmountTzs: 500_000,
    maxAmountTzs: 5_000_000,
    repaymentStructure: 'BIANNUAL_HARVEST_SPLIT',
    requiresCooperativeOfftaker: true,
    purposeExamples: [
      '0.5 - 2.0 acre drip lines & disk filters',
      'Poly tanks & compression fittings',
      'Sub-main PVC headers and valves',
    ],
  },
  SOLAR_WATER_PUMP: {
    category: 'SOLAR_WATER_PUMP',
    name: 'Solar-Powered Surface & Submersible Water Pump',
    nameSw: 'Pampu ya Maji ya Umeme wa Jua',
    description:
      'Photovoltaic solar water pumping system replacing diesel generators for horticultural and coffee nursery irrigation.',
    minTenureMonths: 12,
    maxTenureMonths: 24,
    minAmountTzs: 1_200_000,
    maxAmountTzs: 8_000_000,
    repaymentStructure: 'BIANNUAL_HARVEST_SPLIT',
    requiresCooperativeOfftaker: true,
    purposeExamples: [
      'Submersible DC brushless solar pump',
      'Monocrystalline PV panels with MPPT controller',
      'Borehole or river extraction kit',
    ],
  },
  EQUIPMENT_MECHANIZATION: {
    category: 'EQUIPMENT_MECHANIZATION',
    name: 'Smallholder Mechanization (Power Tillers & Motorized Sprayers)',
    nameSw: 'Zana za Kilimo (Trekta Ndogo na Vipulizia vya Injini)',
    description:
      'Light agricultural mechanization assets empowering farmer groups and commercial smallholders.',
    minTenureMonths: 12,
    maxTenureMonths: 24,
    minAmountTzs: 800_000,
    maxAmountTzs: 10_000_000,
    repaymentStructure: 'BIANNUAL_HARVEST_SPLIT',
    requiresCooperativeOfftaker: true,
    purposeExamples: [
      'Walking 2-wheel diesel power tiller with rotary blades',
      'Motorized knapsack mist blower / sprayer',
      'Electric eco-pulper for wet mill cherry processing',
    ],
  },
};

export function getLoanProduct(category: LoanProductCategory): LoanProductConfig {
  return LOAN_PRODUCTS[category];
}

// ============================================================================
// 3. Agronomic Yield & Pricing Benchmarks (DPR Evaluator)
// ============================================================================

export type SupportedCrop =
  | 'Coffee Arabica'
  | 'Maize'
  | 'Tea'
  | 'Irish Potato'
  | 'Tomato'
  | 'Sunflower';

export interface CropProductionBenchmark {
  crop: SupportedCrop;
  benchmarkYieldKgPerAcre: number;
  cooperativeFloorPriceTzsPerKg: number;
  harvestMonths: number[]; // 1-12 calendar months
  seasonsPerYear: number;
  notes: string;
}

export const CROP_PRODUCTION_BENCHMARKS: Record<SupportedCrop, CropProductionBenchmark> = {
  'Coffee Arabica': {
    crop: 'Coffee Arabica',
    benchmarkYieldKgPerAcre: 1_200, // kg ripe cherry per acre
    cooperativeFloorPriceTzsPerKg: 2_500, // TZS per kg fresh cherry floor
    harvestMonths: [5, 6, 7, 8], // May-August (Northern/Southern Highlands)
    seasonsPerYear: 1,
    notes: 'Ripe red cherry delivered to primary washing station / CPU',
  },
  Maize: {
    crop: 'Maize',
    benchmarkYieldKgPerAcre: 1_800, // kg grain per acre (~20 bags/acre)
    cooperativeFloorPriceTzsPerKg: 800, // TZS per kg dried grain
    harvestMonths: [6, 7, 8],
    seasonsPerYear: 1,
    notes: 'Grade 1 commercial white maize delivered to cooperative silos',
  },
  Tea: {
    crop: 'Tea',
    benchmarkYieldKgPerAcre: 3_500, // kg green leaf per acre
    cooperativeFloorPriceTzsPerKg: 450, // TZS per kg green leaf
    harvestMonths: [1, 2, 3, 4, 10, 11, 12],
    seasonsPerYear: 2,
    notes: 'Two leaves and a bud delivered daily to tea processing factory',
  },
  'Irish Potato': {
    crop: 'Irish Potato',
    benchmarkYieldKgPerAcre: 6_000, // kg per acre
    cooperativeFloorPriceTzsPerKg: 700, // TZS per kg ware potatoes
    harvestMonths: [4, 5, 11, 12],
    seasonsPerYear: 2,
    notes: 'Sorted ware potatoes in Southern Highlands (Njombe/Mbeya)',
  },
  Tomato: {
    crop: 'Tomato',
    benchmarkYieldKgPerAcre: 8_000, // kg per acre
    cooperativeFloorPriceTzsPerKg: 900, // TZS per kg table tomatoes
    harvestMonths: [6, 7, 8, 9],
    seasonsPerYear: 2,
    notes: 'Commercial open-field and irrigated fresh table tomatoes',
  },
  Sunflower: {
    crop: 'Sunflower',
    benchmarkYieldKgPerAcre: 1_000, // kg per acre
    cooperativeFloorPriceTzsPerKg: 1_100, // TZS per kg seed
    harvestMonths: [5, 6, 7],
    seasonsPerYear: 1,
    notes: 'Central corridor oilseed sunflower delivered to expellers',
  },
};

export function getCropBenchmark(crop: SupportedCrop): CropProductionBenchmark {
  return CROP_PRODUCTION_BENCHMARKS[crop];
}

export interface DprEvaluationResult {
  verifiedAcreage: number;
  crop: SupportedCrop;
  benchmarkYieldKgPerAcre: number;
  farmgateFloorPriceTzsPerKg: number;
  projectedGrossRevenueTzs: number;
  maxDprRatioAllowed: number;
  maxAllowableDebtTzs: number;
  requestedLoanAmountTzs: number;
  dprRatio: number;
  isWithinDprLimit: boolean;
  cappedLoanAmountTzs: number;
}

/**
 * Evaluates the Debt-to-Production Ratio (DPR) for a loan application.
 * E[Revenue] = Verified Acreage * Benchmark Yield (kg/acre) * Cooperative Floor Price (TZS/kg)
 * Maximum debt service limit = 30% of projected gross revenue (DPR <= 0.30).
 */
export function evaluateDebtToProductionRatio(
  verifiedAcreage: number,
  crop: SupportedCrop,
  requestedLoanAmountTzs: number,
  customFloorPriceTzs?: number,
  customYieldKg?: number,
  maxDprLimit: number = 0.3
): DprEvaluationResult {
  const benchmark = CROP_PRODUCTION_BENCHMARKS[crop];
  const yieldKg = customYieldKg ?? benchmark.benchmarkYieldKgPerAcre;
  const floorPriceTzs = customFloorPriceTzs ?? benchmark.cooperativeFloorPriceTzsPerKg;

  const validAcreage = Math.max(0, verifiedAcreage);
  const projectedGrossRevenueTzs = Math.round(validAcreage * yieldKg * floorPriceTzs);
  const maxAllowableDebtTzs = Math.floor(projectedGrossRevenueTzs * maxDprLimit);

  const dprRatio =
    projectedGrossRevenueTzs > 0
      ? requestedLoanAmountTzs / projectedGrossRevenueTzs
      : requestedLoanAmountTzs > 0
        ? Infinity
        : 0;

  const isWithinDprLimit = requestedLoanAmountTzs <= maxAllowableDebtTzs && validAcreage > 0;
  const cappedLoanAmountTzs = Math.max(0, Math.min(requestedLoanAmountTzs, maxAllowableDebtTzs));

  return {
    verifiedAcreage: validAcreage,
    crop,
    benchmarkYieldKgPerAcre: yieldKg,
    farmgateFloorPriceTzsPerKg: floorPriceTzs,
    projectedGrossRevenueTzs,
    maxDprRatioAllowed: maxDprLimit,
    maxAllowableDebtTzs,
    requestedLoanAmountTzs,
    dprRatio: Number.isFinite(dprRatio) ? Number(dprRatio.toFixed(4)) : dprRatio,
    isWithinDprLimit,
    cappedLoanAmountTzs,
  };
}

// ============================================================================
// 4. Off-taker Seasonal Repayment Schedule Generation
// ============================================================================

export interface RepaymentInstallment {
  installmentNumber: number;
  month: number;
  type: 'VEGETATIVE_GRACE' | 'HARVEST_DEDUCTION';
  scheduledDeductionTzs: number;
  principalDeductionTzs: number;
  interestDeductionTzs: number;
  remainingBalanceTzs: number;
  notes: string;
}

export interface RepaymentSchedule {
  tenureMonths: number;
  gracePeriodMonths: number;
  activeHarvestDeductionMonths: number;
  totalPrincipalTzs: number;
  totalInterestTzs: number;
  processingFeeTzs: number;
  totalRepaymentTzs: number;
  effectiveAprPercentage: number;
  installments: RepaymentInstallment[];
}

/**
 * Generates an off-taker harvest deduction schedule aligned with crop biological growth cycles.
 * - Input loans: 0 monthly deductions during vegetative growth, 100% of principal + interest deducted
 *   in equal installments during peak cooperative harvest delivery months.
 * - Multi-season equipment: Bi-annual harvest deductions (every 6 months) matching delivery cycles.
 */
export function generateRepaymentSchedule(
  principalTzs: number,
  tenureMonths: number,
  aprPercentage: number,
  processingFeePercentage: number,
  productCategory: LoanProductCategory = 'SEASONAL_INPUTS'
): RepaymentSchedule {
  if (principalTzs <= 0 || tenureMonths <= 0) {
    return {
      tenureMonths,
      gracePeriodMonths: 0,
      activeHarvestDeductionMonths: 0,
      totalPrincipalTzs: 0,
      totalInterestTzs: 0,
      processingFeeTzs: 0,
      totalRepaymentTzs: 0,
      effectiveAprPercentage: aprPercentage,
      installments: [],
    };
  }

  const processingFeeTzs = Math.round(principalTzs * (processingFeePercentage / 100));

  // Simple annual interest prorated for loan tenure duration
  const totalInterestTzs = Math.round(principalTzs * (aprPercentage / 100) * (tenureMonths / 12));
  const totalRepaymentTzs = principalTzs + totalInterestTzs;

  const installments: RepaymentInstallment[] = [];

  if (productCategory === 'SEASONAL_INPUTS') {
    // For short-term seasonal inputs (3-6 months), harvest deductions occur in the final 1-2 months.
    const activeHarvestDeductionMonths = tenureMonths <= 3 ? 1 : 2;
    const gracePeriodMonths = tenureMonths - activeHarvestDeductionMonths;

    const principalPerDeduction = Math.floor(principalTzs / activeHarvestDeductionMonths);
    const interestPerDeduction = Math.floor(totalInterestTzs / activeHarvestDeductionMonths);

    let remainingPrincipal = principalTzs;

    for (let month = 1; month <= tenureMonths; month++) {
      const isHarvestMonth = month > gracePeriodMonths;
      const isLastMonth = month === tenureMonths;

      if (!isHarvestMonth) {
        // Vegetative Grace
        installments.push({
          installmentNumber: month,
          month,
          type: 'VEGETATIVE_GRACE',
          scheduledDeductionTzs: 0,
          principalDeductionTzs: 0,
          interestDeductionTzs: 0,
          remainingBalanceTzs: remainingPrincipal,
          notes: 'Vegetative crop growth stage. 0 TZS deduction — off-taker settlement dormant.',
        });
      } else {
        // Peak Harvest Deduction
        // Handle rounding on the final installment
        const currentPrincipalDeduction = isLastMonth ? remainingPrincipal : principalPerDeduction;

        const currentInterestDeduction = isLastMonth
          ? totalInterestTzs - interestPerDeduction * (activeHarvestDeductionMonths - 1)
          : interestPerDeduction;

        const scheduledDeduction = currentPrincipalDeduction + currentInterestDeduction;
        remainingPrincipal -= currentPrincipalDeduction;

        installments.push({
          installmentNumber: month,
          month,
          type: 'HARVEST_DEDUCTION',
          scheduledDeductionTzs: scheduledDeduction,
          principalDeductionTzs: currentPrincipalDeduction,
          interestDeductionTzs: currentInterestDeduction,
          remainingBalanceTzs: Math.max(0, remainingPrincipal),
          notes: `Peak harvest wet mill delivery deduction settled directly via cooperative off-taker payroll.`,
        });
      }
    }

    return {
      tenureMonths,
      gracePeriodMonths,
      activeHarvestDeductionMonths,
      totalPrincipalTzs: principalTzs,
      totalInterestTzs,
      processingFeeTzs,
      totalRepaymentTzs,
      effectiveAprPercentage: aprPercentage,
      installments,
    };
  } else {
    // Multi-season equipment & irrigation loans (12-24 months):
    // Deductions scheduled semi-annually (months 6, 12, 18, 24).
    const harvestDeductionMonths: number[] = [];
    for (let m = 6; m <= tenureMonths; m += 6) {
      harvestDeductionMonths.push(m);
    }
    if (harvestDeductionMonths.length === 0) {
      harvestDeductionMonths.push(tenureMonths);
    }

    const numDeductions = harvestDeductionMonths.length;
    const gracePeriodMonths = tenureMonths - numDeductions;
    const principalPerDeduction = Math.floor(principalTzs / numDeductions);
    const interestPerDeduction = Math.floor(totalInterestTzs / numDeductions);

    let remainingPrincipal = principalTzs;
    let deductionCount = 0;

    for (let month = 1; month <= tenureMonths; month++) {
      const isHarvestMonth = harvestDeductionMonths.includes(month);

      if (!isHarvestMonth) {
        installments.push({
          installmentNumber: month,
          month,
          type: 'VEGETATIVE_GRACE',
          scheduledDeductionTzs: 0,
          principalDeductionTzs: 0,
          interestDeductionTzs: 0,
          remainingBalanceTzs: remainingPrincipal,
          notes: 'Equipment active in field. Off-season / vegetative grace window.',
        });
      } else {
        deductionCount++;
        const isLastDeduction = deductionCount === numDeductions;

        const currentPrincipalDeduction = isLastDeduction
          ? remainingPrincipal
          : principalPerDeduction;

        const currentInterestDeduction = isLastDeduction
          ? totalInterestTzs - interestPerDeduction * (numDeductions - 1)
          : interestPerDeduction;

        const scheduledDeduction = currentPrincipalDeduction + currentInterestDeduction;
        remainingPrincipal -= currentPrincipalDeduction;

        installments.push({
          installmentNumber: month,
          month,
          type: 'HARVEST_DEDUCTION',
          scheduledDeductionTzs: scheduledDeduction,
          principalDeductionTzs: currentPrincipalDeduction,
          interestDeductionTzs: currentInterestDeduction,
          remainingBalanceTzs: Math.max(0, remainingPrincipal),
          notes: `Biannual harvest deduction ${deductionCount}/${numDeductions} collected through cooperative export settlement.`,
        });
      }
    }

    return {
      tenureMonths,
      gracePeriodMonths,
      activeHarvestDeductionMonths: numDeductions,
      totalPrincipalTzs: principalTzs,
      totalInterestTzs,
      processingFeeTzs,
      totalRepaymentTzs,
      effectiveAprPercentage: aprPercentage,
      installments,
    };
  }
}

// ============================================================================
// 5. Tamper-Evident Credit Passport Token (SHA-256)
// ============================================================================

export interface CreditPassportPayload {
  farmerId: string;
  cooperativeId: string;
  agroIdScore: number;
  creditTier: CreditRatingTier;
  maxCreditLimitTzs: number;
  verifiedAcreage: number;
  issuanceTimestamp: number;
  expiryTimestamp: number;
}

export interface CreditPassportToken extends CreditPassportPayload {
  integrityHash: string;
  tokenString: string;
}

export interface TokenVerificationResult {
  isValid: boolean;
  isExpired: boolean;
  isTampered: boolean;
  reason: 'VALID' | 'TAMPER_DETECTED' | 'EXPIRED' | 'MALFORMED_TOKEN';
  payload?: CreditPassportPayload;
}

/**
 * Builds the canonical string representation of a passport payload for deterministic hashing.
 */
export function buildCanonicalPassportString(payload: CreditPassportPayload): string {
  return [
    `farmerId=${payload.farmerId}`,
    `cooperativeId=${payload.cooperativeId}`,
    `agroIdScore=${payload.agroIdScore}`,
    `creditTier=${payload.creditTier}`,
    `maxCreditLimitTzs=${payload.maxCreditLimitTzs}`,
    `verifiedAcreage=${payload.verifiedAcreage}`,
    `issuanceTimestamp=${payload.issuanceTimestamp}`,
    `expiryTimestamp=${payload.expiryTimestamp}`,
  ].join('|');
}

/**
 * Computes the SHA-256 cryptographic integrity hash for a passport payload.
 */
export function computePassportIntegrityHash(payload: CreditPassportPayload): string {
  const canonical = buildCanonicalPassportString(payload);
  const encoder = new TextEncoder();
  const bytes = encoder.encode(canonical);
  return bytesToHex(sha256(bytes));
}

function encodeBase64Url(str: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(str, 'utf-8').toString('base64url');
  }
  const base64 = btoa(unescape(encodeURIComponent(str)));
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Url(base64url: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(base64url, 'base64url').toString('utf-8');
  }
  let base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  return decodeURIComponent(escape(atob(base64)));
}

/**
 * Generates an immutable, verifiable Credit Passport Token containing farmer Agro-ID credentials,
 * verified acreage, a 90-day expiry, and a SHA-256 integrity hash.
 */
export function generateCreditPassportToken(
  farmerId: string,
  cooperativeId: string,
  agroIdScore: number,
  creditTier: CreditRatingTier,
  maxCreditLimitTzs: number,
  verifiedAcreage: number,
  issuanceTimestamp: number = Date.now()
): CreditPassportToken {
  const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;
  const expiryTimestamp = issuanceTimestamp + NINETY_DAYS_MS;

  const payload: CreditPassportPayload = {
    farmerId,
    cooperativeId,
    agroIdScore,
    creditTier,
    maxCreditLimitTzs,
    verifiedAcreage,
    issuanceTimestamp,
    expiryTimestamp,
  };

  const integrityHash = computePassportIntegrityHash(payload);

  const fullToken = {
    ...payload,
    integrityHash,
  };

  const tokenString = encodeBase64Url(JSON.stringify(fullToken));

  return {
    ...fullToken,
    tokenString,
  };
}

/**
 * Verifies that a Credit Passport Token or serialized string has not been tampered with
 * and has not expired.
 */
export function verifyCreditPassportToken(
  tokenOrString: CreditPassportToken | string,
  options?: { currentTimeMs?: number }
): TokenVerificationResult {
  const currentTimeMs = options?.currentTimeMs ?? Date.now();

  let token: CreditPassportToken;
  if (typeof tokenOrString === 'string') {
    try {
      const decodedJson = decodeBase64Url(tokenOrString);
      token = JSON.parse(decodedJson);
    } catch {
      return {
        isValid: false,
        isExpired: false,
        isTampered: true,
        reason: 'MALFORMED_TOKEN',
      };
    }
  } else {
    token = tokenOrString;
  }

  if (
    !token ||
    typeof token !== 'object' ||
    !token.farmerId ||
    !token.integrityHash ||
    typeof token.agroIdScore !== 'number'
  ) {
    return {
      isValid: false,
      isExpired: false,
      isTampered: true,
      reason: 'MALFORMED_TOKEN',
    };
  }

  const payload: CreditPassportPayload = {
    farmerId: token.farmerId,
    cooperativeId: token.cooperativeId,
    agroIdScore: token.agroIdScore,
    creditTier: token.creditTier,
    maxCreditLimitTzs: token.maxCreditLimitTzs,
    verifiedAcreage: token.verifiedAcreage,
    issuanceTimestamp: token.issuanceTimestamp,
    expiryTimestamp: token.expiryTimestamp,
  };

  const expectedHash = computePassportIntegrityHash(payload);
  const isHashMatch = expectedHash.toLowerCase() === token.integrityHash.toLowerCase();

  if (!isHashMatch) {
    return {
      isValid: false,
      isExpired: false,
      isTampered: true,
      reason: 'TAMPER_DETECTED',
      payload,
    };
  }

  if (currentTimeMs > token.expiryTimestamp) {
    return {
      isValid: false,
      isExpired: true,
      isTampered: false,
      reason: 'EXPIRED',
      payload,
    };
  }

  return {
    isValid: true,
    isExpired: false,
    isTampered: false,
    reason: 'VALID',
    payload,
  };
}

// ============================================================================
// 6. Loan Pre-Qualification Underwriter
// ============================================================================

export type UnderwritingDecision = 'APPROVED' | 'APPROVED_CAPPED' | 'REFERRED' | 'DECLINED';

export interface CooperativeOfftakerAgreement {
  cooperativeId: string;
  cooperativeName: string;
  hasActiveAgreement: boolean;
  contractVerifiedDate?: string;
  deductionSettlementChannel: 'WET_MILL_PAYROLL' | 'GRAIN_SILO_PAYOUT' | 'MOBILE_MONEY_SPLIT';
}

export interface LoanApplicationRequest {
  farmerId: string;
  scoreResult: AgroIdScoreResult;
  productCategory: LoanProductCategory;
  requestedAmountTzs: number;
  tenureMonths: number;
  crop: SupportedCrop;
  verifiedAcreage: number;
  cooperativeAgreement: CooperativeOfftakerAgreement;
  lenderId?: string;
  applicationTimestamp?: number;
}

export interface UnderwritingResult {
  applicationId: string;
  farmerId: string;
  lender: LenderProfile;
  product: LoanProductConfig;
  decision: UnderwritingDecision;
  decisionReasons: string[];
  requestedAmountTzs: number;
  approvedAmountTzs: number;
  tenureMonths: number;
  appliedAprPercentage: number;
  processingFeeTzs: number;
  dprEvaluation: DprEvaluationResult;
  repaymentSchedule?: RepaymentSchedule;
  creditPassportToken?: CreditPassportToken;
  underwrittenAt: number;
}

/**
 * Maps credit rating tiers to an ordinal risk rank for policy comparison.
 * Higher rank = better credit quality.
 */
const TIER_RANK: Record<CreditRatingTier, number> = {
  AAA: 5,
  AA: 4,
  A: 3,
  B: 2,
  C: 1,
  D: 0,
};

/**
 * Deterministic 60-Second SACCO & Agribusiness Underwriting Gateway.
 * Evaluates Agro-ID deterministic credit scores, off-taker agreements, and
 * Debt-to-Production Ratio (DPR) to deliver instant loan approvals or caps.
 */
export function underwriteLoanApplication(request: LoanApplicationRequest): UnderwritingResult {
  const underwrittenAt = request.applicationTimestamp ?? Date.now();
  const applicationId = `UW-${request.farmerId}-${underwrittenAt}`;

  const lenderId = request.lenderId ?? 'mwanga_hakika';
  const lender = LENDER_REGISTRY[lenderId] ?? LENDER_REGISTRY['mwanga_hakika'];
  const product = LOAN_PRODUCTS[request.productCategory];

  const decisionReasons: string[] = [];

  // 1. Evaluate Debt-to-Production Ratio (DPR)
  const dprEvaluation = evaluateDebtToProductionRatio(
    request.verifiedAcreage,
    request.crop,
    request.requestedAmountTzs,
    undefined,
    undefined,
    lender.policy.maxDprAllowed
  );

  // 2. Check Severe Disqualifications (DECLINED)
  const flags = request.scoreResult.flags || [];
  const hasHistoricalDefault = flags.includes('HISTORICAL_DEFAULT_PENALTY');
  const hasActiveOverdue = flags.includes('ACTIVE_OVERDUE_BALANCE');
  const hasPenalties = request.scoreResult.breakdown.penalties > 0;

  if (request.scoreResult.tier === 'D') {
    decisionReasons.push(
      'DECLINED: Tier D rating indicates prohibitive credit risk or severe performance issues.'
    );
    return {
      applicationId,
      farmerId: request.farmerId,
      lender,
      product,
      decision: 'DECLINED',
      decisionReasons,
      requestedAmountTzs: request.requestedAmountTzs,
      approvedAmountTzs: 0,
      tenureMonths: request.tenureMonths,
      appliedAprPercentage: lender.policy.baseAprPercentage + 10.0,
      processingFeeTzs: 0,
      dprEvaluation,
      underwrittenAt,
    };
  }

  if (hasHistoricalDefault || hasActiveOverdue || hasPenalties) {
    decisionReasons.push(
      'DECLINED: Active default penalty or overdue balance flagged on credit record.'
    );
    return {
      applicationId,
      farmerId: request.farmerId,
      lender,
      product,
      decision: 'DECLINED',
      decisionReasons,
      requestedAmountTzs: request.requestedAmountTzs,
      approvedAmountTzs: 0,
      tenureMonths: request.tenureMonths,
      appliedAprPercentage: lender.policy.baseAprPercentage + 10.0,
      processingFeeTzs: 0,
      dprEvaluation,
      underwrittenAt,
    };
  }

  // Check Lender Risk Policy Tier Requirement
  const lenderMinRank = TIER_RANK[lender.policy.minTier];
  const farmerRank = TIER_RANK[request.scoreResult.tier];

  if (farmerRank < lenderMinRank) {
    decisionReasons.push(
      `DECLINED: Farmer credit tier ${request.scoreResult.tier} does not meet lender's minimum risk threshold (${lender.policy.minTier}).`
    );
    return {
      applicationId,
      farmerId: request.farmerId,
      lender,
      product,
      decision: 'DECLINED',
      decisionReasons,
      requestedAmountTzs: request.requestedAmountTzs,
      approvedAmountTzs: 0,
      tenureMonths: request.tenureMonths,
      appliedAprPercentage: lender.policy.baseAprPercentage,
      processingFeeTzs: 0,
      dprEvaluation,
      underwrittenAt,
    };
  }

  // Check Numerical Score Requirement
  if (request.scoreResult.total_score < lender.policy.minAgroIdScore) {
    decisionReasons.push(
      `DECLINED: Agro-ID score (${request.scoreResult.total_score}) is below lender requirement of ${lender.policy.minAgroIdScore}.`
    );
    return {
      applicationId,
      farmerId: request.farmerId,
      lender,
      product,
      decision: 'DECLINED',
      decisionReasons,
      requestedAmountTzs: request.requestedAmountTzs,
      approvedAmountTzs: 0,
      tenureMonths: request.tenureMonths,
      appliedAprPercentage: lender.policy.baseAprPercentage,
      processingFeeTzs: 0,
      dprEvaluation,
      underwrittenAt,
    };
  }

  // Check Off-taker Agreement
  if (
    (lender.policy.requiresCooperativeOfftaker || product.requiresCooperativeOfftaker) &&
    !request.cooperativeAgreement.hasActiveAgreement
  ) {
    decisionReasons.push(
      'DECLINED: Missing active cooperative off-taker deduction agreement required for wet mill settlement.'
    );
    return {
      applicationId,
      farmerId: request.farmerId,
      lender,
      product,
      decision: 'DECLINED',
      decisionReasons,
      requestedAmountTzs: request.requestedAmountTzs,
      approvedAmountTzs: 0,
      tenureMonths: request.tenureMonths,
      appliedAprPercentage: lender.policy.baseAprPercentage,
      processingFeeTzs: 0,
      dprEvaluation,
      underwrittenAt,
    };
  }

  // 3. Check Conditions Requiring Loan Officer Referral (REFERRED)
  const isColdStart = request.scoreResult.is_cold_start || flags.includes('COLD_START');
  const hasTareAnomaly = flags.includes('TARE_FRAUD_ANOMALY');
  const hasUnverifiedAcreage = request.verifiedAcreage <= 0;

  if (isColdStart) {
    decisionReasons.push(
      'REFERRED: First-time cold start applicant without delivery history; requires SACCO loan officer farm visit.'
    );
    return {
      applicationId,
      farmerId: request.farmerId,
      lender,
      product,
      decision: 'REFERRED',
      decisionReasons,
      requestedAmountTzs: request.requestedAmountTzs,
      approvedAmountTzs: 0,
      tenureMonths: request.tenureMonths,
      appliedAprPercentage: lender.policy.baseAprPercentage + 3.0,
      processingFeeTzs: 0,
      dprEvaluation,
      underwrittenAt,
    };
  }

  if (hasTareAnomaly) {
    decisionReasons.push(
      'REFERRED: Tare fraud anomaly flagged in intake records; requires SACCO officer manual review of scale logs.'
    );
    return {
      applicationId,
      farmerId: request.farmerId,
      lender,
      product,
      decision: 'REFERRED',
      decisionReasons,
      requestedAmountTzs: request.requestedAmountTzs,
      approvedAmountTzs: 0,
      tenureMonths: request.tenureMonths,
      appliedAprPercentage: lender.policy.baseAprPercentage + 3.0,
      processingFeeTzs: 0,
      dprEvaluation,
      underwrittenAt,
    };
  }

  if (hasUnverifiedAcreage) {
    decisionReasons.push(
      'REFERRED: Agricultural parcel acreage is unverified; agronomic GPS boundary survey required.'
    );
    return {
      applicationId,
      farmerId: request.farmerId,
      lender,
      product,
      decision: 'REFERRED',
      decisionReasons,
      requestedAmountTzs: request.requestedAmountTzs,
      approvedAmountTzs: 0,
      tenureMonths: request.tenureMonths,
      appliedAprPercentage: lender.policy.baseAprPercentage,
      processingFeeTzs: 0,
      dprEvaluation,
      underwrittenAt,
    };
  }

  // 4. Compute Risk-Adjusted Interest Rate
  const riskDelta = lender.policy.tierRiskAdjustments[request.scoreResult.tier] ?? 0;
  const appliedAprPercentage = Math.max(5.0, lender.policy.baseAprPercentage + riskDelta);

  // 5. Compute Maximum Approved Amount Across All Constraining Caps
  // Cap 1: Tier max credit limit from Agro-ID engine
  const tierMaxLimit = request.scoreResult.max_credit_limit_tzs;
  // Cap 2: Lender max ticket size
  const lenderMaxLimit = lender.policy.maxTicketSizeTzs;
  // Cap 3: Loan product upper boundary
  const productMaxLimit = product.maxAmountTzs;
  // Cap 4: Debt-to-Production Ratio (30% of projected revenue)
  const dprMaxLimit = dprEvaluation.maxAllowableDebtTzs;

  const maxEligibleAmountTzs = Math.min(tierMaxLimit, lenderMaxLimit, productMaxLimit, dprMaxLimit);

  // Check if minimum ticket size can be met
  if (maxEligibleAmountTzs < product.minAmountTzs) {
    decisionReasons.push(
      `DECLINED: Capped allowable loan (${maxEligibleAmountTzs.toLocaleString()} TZS) is below minimum product ticket size (${product.minAmountTzs.toLocaleString()} TZS).`
    );
    return {
      applicationId,
      farmerId: request.farmerId,
      lender,
      product,
      decision: 'DECLINED',
      decisionReasons,
      requestedAmountTzs: request.requestedAmountTzs,
      approvedAmountTzs: 0,
      tenureMonths: request.tenureMonths,
      appliedAprPercentage,
      processingFeeTzs: 0,
      dprEvaluation,
      underwrittenAt,
    };
  }

  // Determine Approval vs Approval Capped
  let decision: UnderwritingDecision = 'APPROVED';
  let approvedAmountTzs = request.requestedAmountTzs;

  if (request.requestedAmountTzs > maxEligibleAmountTzs) {
    decision = 'APPROVED_CAPPED';
    approvedAmountTzs = maxEligibleAmountTzs;

    if (request.requestedAmountTzs > dprMaxLimit) {
      decisionReasons.push(
        `Requested loan (${request.requestedAmountTzs.toLocaleString()} TZS) exceeds 30% Debt-to-Production Ratio cap (${dprMaxLimit.toLocaleString()} TZS). Capped to safe debt service limit.`
      );
    }
    if (request.requestedAmountTzs > tierMaxLimit) {
      decisionReasons.push(
        `Requested loan exceeds Agro-ID Tier ${request.scoreResult.tier} maximum credit limit (${tierMaxLimit.toLocaleString()} TZS).`
      );
    }
    if (request.requestedAmountTzs > lenderMaxLimit) {
      decisionReasons.push(
        `Requested loan exceeds lender's institutional max ticket size (${lenderMaxLimit.toLocaleString()} TZS).`
      );
    }
  } else {
    decisionReasons.push(
      `Loan approved for full requested ticket size (${approvedAmountTzs.toLocaleString()} TZS) backed by Agro-ID Tier ${request.scoreResult.tier} rating.`
    );
  }

  // 6. Validate & Normalize Tenure
  const tenureMonths = Math.min(
    Math.max(request.tenureMonths, product.minTenureMonths),
    product.maxTenureMonths
  );

  // 7. Generate Off-taker Seasonal Repayment Schedule
  const repaymentSchedule = generateRepaymentSchedule(
    approvedAmountTzs,
    tenureMonths,
    appliedAprPercentage,
    lender.policy.processingFeePercentage,
    request.productCategory
  );

  // 8. Generate Tamper-Evident Credit Passport Token
  const creditPassportToken = generateCreditPassportToken(
    request.farmerId,
    request.cooperativeAgreement.cooperativeId,
    request.scoreResult.total_score,
    request.scoreResult.tier,
    approvedAmountTzs,
    request.verifiedAcreage,
    underwrittenAt
  );

  return {
    applicationId,
    farmerId: request.farmerId,
    lender,
    product,
    decision,
    decisionReasons,
    requestedAmountTzs: request.requestedAmountTzs,
    approvedAmountTzs,
    tenureMonths,
    appliedAprPercentage,
    processingFeeTzs: repaymentSchedule.processingFeeTzs,
    dprEvaluation,
    repaymentSchedule,
    creditPassportToken,
    underwrittenAt,
  };
}
