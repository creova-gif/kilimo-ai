import { COLORS, withAlpha } from '../../constants/colors';
export type CreditRatingTier = 'AAA' | 'AA' | 'A' | 'B' | 'C' | 'D';

export interface DeliveryRecord {
  delivery_id: string;
  timestamp: number;
  net_kg: number;
  tare_kg: number;
  standard_tare_kg: number;
  grade: 'A' | 'B' | 'C';
}

export interface FarmCapitalProfile {
  verified_parcel: boolean;
  acreage: number;
  tree_count: number;
  average_tree_age_years: number;
}

export interface LoanHistoryProfile {
  total_loans_issued: number;
  loans_repaid_on_time: number;
  historical_defaults_count: number;
  current_overdue_balance: number;
}

export interface FarmerCreditProfile {
  farmer_id: string;
  deliveries: DeliveryRecord[];
  farm_capital: FarmCapitalProfile;
  loan_history: LoanHistoryProfile;
}

export interface AgroIdScoreBreakdown {
  delivery_stability_score: number; // max 200
  tare_honesty_and_quality_score: number; // max 150
  farm_capital_score: number; // max 50
  repayment_discipline_score: number; // max 150
  penalties: number; // deductions
}

export interface AgroIdScoreResult {
  farmer_id: string;
  total_score: number; // bounded between 300 and 850
  tier: CreditRatingTier;
  is_cold_start: boolean;
  breakdown: AgroIdScoreBreakdown;
  flags: string[];
  max_credit_limit_tzs: number;
}

/**
 * Calculates standard deviation and mean for a series of numbers.
 */
function calculateMeanAndStdDev(values: number[]): { mean: number; stdDev: number } {
  if (values.length === 0) return { mean: 0, stdDev: 0 };
  const mean = values.reduce((acc, v) => acc + v, 0) / values.length;
  if (values.length === 1) return { mean, stdDev: 0 };
  const variance = values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / values.length;
  return { mean, stdDev: Math.sqrt(variance) };
}

/**
 * Deterministically computes the quantitative PlotBadge credit score (300-850)
 * for unbanked smallholder farmers based on physical delivery records,
 * tare honesty, farm capital, and repayment discipline.
 */
export function calculateAgroIdScore(profile: FarmerCreditProfile): AgroIdScoreResult {
  const flags: string[] = [];
  const deliveries = profile.deliveries;

  // 1. Cold-start check
  if (!deliveries || deliveries.length === 0) {
    flags.push('COLD_START');
    const baseScore = profile.farm_capital.verified_parcel ? 460 : 450;
    return {
      farmer_id: profile.farmer_id,
      total_score: baseScore,
      tier: 'C',
      is_cold_start: true,
      breakdown: {
        delivery_stability_score: 50,
        tare_honesty_and_quality_score: 50,
        farm_capital_score: profile.farm_capital.verified_parcel ? 25 : 15,
        repayment_discipline_score: 50,
        penalties: 0,
      },
      flags,
      max_credit_limit_tzs: 250_000, // conservative provisional credit limit
    };
  }

  // 2. Component 1: Delivery Consistency & Volume Stability (w1 = 200 pts)
  const deliveryVolumes = deliveries.map((d) => d.net_kg);
  const { mean, stdDev } = calculateMeanAndStdDev(deliveryVolumes);
  const cv = mean > 0 ? stdDev / mean : 1.0;

  let deliveryScore: number;
  // Consistency scoring requires at least 3 deliveries to establish a baseline
  if (deliveries.length >= 3) {
    if (cv <= 0.15) {
      deliveryScore = 200;
    } else if (cv <= 0.35) {
      deliveryScore = 150;
    } else if (cv <= 0.6) {
      deliveryScore = 100;
    } else {
      deliveryScore = 50;
    }
  } else {
    // Fewer than 3 deliveries defaults to conservative volume stability score
    deliveryScore = deliveries.length === 2 ? 75 : 50;
  }

  // Bonus for consistent season volume (>1,000 kg total)
  const totalVolume = deliveryVolumes.reduce((acc, v) => acc + v, 0);
  if (totalVolume >= 1000 && deliveryScore < 200) {
    deliveryScore = Math.min(200, deliveryScore + 25);
  }

  // 3. Component 2: Tare Honesty & Quality Grade (w2 = 150 pts)
  let tareAnomalies = 0;
  let gradeAPoints = 0;

  for (const d of deliveries) {
    const stdTare = d.standard_tare_kg > 0 ? d.standard_tare_kg : 1.0;
    const tareVariance = Math.abs(d.tare_kg - stdTare) / stdTare;
    if (tareVariance > 0.03) {
      tareAnomalies++;
    }
    if (d.grade === 'A') {
      gradeAPoints += 1.0;
    } else if (d.grade === 'B') {
      gradeAPoints += 0.6;
    } else {
      gradeAPoints += 0.2;
    }
  }

  const tareAnomalyRate = tareAnomalies / deliveries.length;
  let tareFactor = 1.0;
  if (tareAnomalyRate > 0.1) {
    tareFactor = 0.0;
    flags.push('TARE_FRAUD_ANOMALY');
  } else if (tareAnomalyRate > 0.03) {
    tareFactor = 0.5;
  }

  const qualityRatio = gradeAPoints / deliveries.length;
  const tareHonestyScore = Math.round(150 * (tareFactor * 0.6 + qualityRatio * 0.4));

  // 4. Component 3: Farm Capital & Tree Maturity (w3 = 50 pts)
  let farmCapitalScore = 0;
  if (profile.farm_capital.verified_parcel) {
    farmCapitalScore += 15;
  }
  const treeAge = profile.farm_capital.average_tree_age_years;
  if (treeAge >= 5 && treeAge <= 15) {
    farmCapitalScore += 25; // peak maturity
  } else if (treeAge >= 3 && treeAge <= 25) {
    farmCapitalScore += 18;
  } else {
    farmCapitalScore += 10;
  }
  if (profile.farm_capital.acreage >= 2.0) {
    farmCapitalScore += 10;
  } else {
    farmCapitalScore += 5;
  }
  farmCapitalScore = Math.min(50, farmCapitalScore);

  // 5. Component 4: Repayment Discipline (w4 = 150 pts)
  let repaymentScore = 100; // default for clean record
  let penalties = 0;

  if (profile.loan_history.total_loans_issued > 0) {
    const onTimeRatio =
      profile.loan_history.loans_repaid_on_time / profile.loan_history.total_loans_issued;
    repaymentScore = Math.round(150 * onTimeRatio);
  }

  // Penalty for defaults or overdue balance
  if (profile.loan_history.historical_defaults_count > 0) {
    penalties += profile.loan_history.historical_defaults_count * 150;
    flags.push('HISTORICAL_DEFAULT_PENALTY');
  }
  if (profile.loan_history.current_overdue_balance > 0) {
    penalties += 50;
    flags.push('ACTIVE_OVERDUE_BALANCE');
  }

  // 6. Aggregate Total Score
  const rawSum =
    300 + deliveryScore + tareHonestyScore + farmCapitalScore + repaymentScore - penalties;

  const totalScore = Math.max(300, Math.min(850, rawSum));

  // Determine Credit Tier
  let tier: CreditRatingTier;
  let maxCreditLimit: number;

  if (totalScore >= 750) {
    tier = 'AAA';
    maxCreditLimit = 3_000_000; // 3M TZS (~$1,150)
  } else if (totalScore >= 670) {
    tier = 'AA';
    maxCreditLimit = 1_800_000;
  } else if (totalScore >= 580) {
    tier = 'A';
    maxCreditLimit = 1_000_000;
  } else if (totalScore >= 500) {
    tier = 'B';
    maxCreditLimit = 500_000;
  } else if (totalScore >= 400) {
    tier = 'C';
    maxCreditLimit = 250_000;
  } else {
    tier = 'D';
    maxCreditLimit = 0;
  }

  return {
    farmer_id: profile.farmer_id,
    total_score: totalScore,
    tier,
    is_cold_start: false,
    breakdown: {
      delivery_stability_score: deliveryScore,
      tare_honesty_and_quality_score: tareHonestyScore,
      farm_capital_score: farmCapitalScore,
      repayment_discipline_score: repaymentScore,
      penalties,
    },
    flags,
    max_credit_limit_tzs: maxCreditLimit,
  };
}

export function getTierBadgeInfo(
  tier: CreditRatingTier,
  language: 'sw' | 'en' = 'en'
): {
  label: string;
  sublabel: string;
  color: string;
  bgColor: string;
  borderColor: string;
} {
  switch (tier) {
    case 'AAA':
      return {
        label: language === 'sw' ? 'Tier AAA · Bora Kabisa' : 'Tier AAA · Prime Elite',
        sublabel: language === 'sw' ? 'Mkulima wa Ngazi ya Juu' : 'Super Prime Credit Standing',
        color: COLORS.brandPrimary,
        bgColor: withAlpha(COLORS.brandPrimary, 0.15),
        borderColor: COLORS.brandPrimary,
      };
    case 'AA':
      return {
        label: language === 'sw' ? 'Tier AA · Nzuri Sana' : 'Tier AA · Excellent',
        sublabel: language === 'sw' ? 'Uthabiti Mkubwa' : 'Excellent Quality & Repayment',
        color: COLORS.teal[500],
        bgColor: withAlpha(COLORS.teal[500], 0.15),
        borderColor: COLORS.teal[500],
      };
    case 'A':
      return {
        label: language === 'sw' ? 'Tier A · Imara' : 'Tier A · Strong',
        sublabel: language === 'sw' ? 'Rekodi Imara ya Uwasilishaji' : 'High Delivery Consistency',
        color: COLORS.teal[400],
        bgColor: withAlpha(COLORS.teal[400], 0.15),
        borderColor: COLORS.teal[400],
      };
    case 'B':
      return {
        label: language === 'sw' ? 'Tier B · Wastani' : 'Tier B · Moderate',
        sublabel: language === 'sw' ? 'Ustahiki wa Kawaida' : 'Moderate Credit Standing',
        color: COLORS.amber[500],
        bgColor: withAlpha(COLORS.amber[500], 0.15),
        borderColor: COLORS.amber[500],
      };
    case 'C':
      return {
        label: language === 'sw' ? 'Tier C · Ya Awali' : 'Tier C · Provisional',
        sublabel: language === 'sw' ? 'Mkulima Mpya / Rekodi Fupi' : 'Provisional / Early Stage',
        color: COLORS.sky[400],
        bgColor: withAlpha(COLORS.sky[400], 0.15),
        borderColor: COLORS.sky[400],
      };
    case 'D':
    default:
      return {
        label: language === 'sw' ? 'Tier D · Chini' : 'Tier D · Restricted',
        sublabel: language === 'sw' ? 'Inahitaji Usimamizi' : 'High Risk / Overdue Balance',
        color: COLORS.red[500],
        bgColor: withAlpha(COLORS.red[500], 0.15),
        borderColor: COLORS.red[500],
      };
  }
}

/**
 * Returns deterministic sample/default credit profile for a farmer.
 */
export function getDefaultCreditProfile(
  farmerId: string,
  overrides?: Partial<FarmerCreditProfile>
): FarmerCreditProfile {
  return {
    farmer_id: farmerId,
    deliveries: [
      {
        delivery_id: 'del-01',
        timestamp: Date.now() - 30 * 86400000,
        net_kg: 240,
        tare_kg: 1.5,
        standard_tare_kg: 1.5,
        grade: 'A',
      },
      {
        delivery_id: 'del-02',
        timestamp: Date.now() - 20 * 86400000,
        net_kg: 255,
        tare_kg: 1.5,
        standard_tare_kg: 1.5,
        grade: 'A',
      },
      {
        delivery_id: 'del-03',
        timestamp: Date.now() - 10 * 86400000,
        net_kg: 235,
        tare_kg: 1.5,
        standard_tare_kg: 1.5,
        grade: 'A',
      },
      {
        delivery_id: 'del-04',
        timestamp: Date.now() - 3 * 86400000,
        net_kg: 260,
        tare_kg: 1.5,
        standard_tare_kg: 1.5,
        grade: 'A',
      },
    ],
    farm_capital: {
      verified_parcel: true,
      acreage: 3.5,
      tree_count: 850,
      average_tree_age_years: 8,
    },
    loan_history: {
      total_loans_issued: 3,
      loans_repaid_on_time: 3,
      historical_defaults_count: 0,
      current_overdue_balance: 0,
    },
    ...overrides,
  };
}
