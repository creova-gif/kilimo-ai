import { calculateAgroIdScore, FarmerCreditProfile } from '../lib/agroid/scoreEngine';

describe('RillBadge 300-850 Deterministic Scoring Engine', () => {
  it('assigns provisional cold-start score to newly registered farmers', () => {
    const profile: FarmerCreditProfile = {
      farmer_id: 'farmer_new_01',
      deliveries: [],
      farm_capital: {
        verified_parcel: true,
        acreage: 2.5,
        tree_count: 800,
        average_tree_age_years: 6,
      },
      loan_history: {
        total_loans_issued: 0,
        loans_repaid_on_time: 0,
        historical_defaults_count: 0,
        current_overdue_balance: 0,
      },
    };

    const res = calculateAgroIdScore(profile);
    expect(res.is_cold_start).toBe(true);
    expect(res.total_score).toBe(460); // 450 + 10 verified parcel bonus
    expect(res.tier).toBe('C');
    expect(res.flags).toContain('COLD_START');
    expect(res.max_credit_limit_tzs).toBe(250_000);
  });

  it('awards Tier AAA (750+) to farmers with stable deliveries, high tare honesty, and 100% repayment', () => {
    // 10 deliveries with low variance (mean ~150kg, low std dev)
    const deliveries = [
      {
        delivery_id: 'd1',
        timestamp: 1,
        net_kg: 148,
        tare_kg: 1.0,
        standard_tare_kg: 1.0,
        grade: 'A' as const,
      },
      {
        delivery_id: 'd2',
        timestamp: 2,
        net_kg: 152,
        tare_kg: 1.0,
        standard_tare_kg: 1.0,
        grade: 'A' as const,
      },
      {
        delivery_id: 'd3',
        timestamp: 3,
        net_kg: 150,
        tare_kg: 1.01,
        standard_tare_kg: 1.0,
        grade: 'A' as const,
      },
      {
        delivery_id: 'd4',
        timestamp: 4,
        net_kg: 155,
        tare_kg: 1.0,
        standard_tare_kg: 1.0,
        grade: 'A' as const,
      },
      {
        delivery_id: 'd5',
        timestamp: 5,
        net_kg: 147,
        tare_kg: 1.0,
        standard_tare_kg: 1.0,
        grade: 'A' as const,
      },
      {
        delivery_id: 'd6',
        timestamp: 6,
        net_kg: 151,
        tare_kg: 1.0,
        standard_tare_kg: 1.0,
        grade: 'A' as const,
      },
      {
        delivery_id: 'd7',
        timestamp: 7,
        net_kg: 149,
        tare_kg: 1.0,
        standard_tare_kg: 1.0,
        grade: 'A' as const,
      },
      {
        delivery_id: 'd8',
        timestamp: 8,
        net_kg: 153,
        tare_kg: 1.0,
        standard_tare_kg: 1.0,
        grade: 'A' as const,
      },
    ];

    const profile: FarmerCreditProfile = {
      farmer_id: 'farmer_star_01',
      deliveries,
      farm_capital: {
        verified_parcel: true,
        acreage: 3.5,
        tree_count: 1200,
        average_tree_age_years: 8, // peak maturity (5-15)
      },
      loan_history: {
        total_loans_issued: 3,
        loans_repaid_on_time: 3, // 100% on time
        historical_defaults_count: 0,
        current_overdue_balance: 0,
      },
    };

    const res = calculateAgroIdScore(profile);
    expect(res.is_cold_start).toBe(false);
    expect(res.total_score).toBeGreaterThanOrEqual(750);
    expect(res.tier).toBe('AAA');
    expect(res.max_credit_limit_tzs).toBe(3_000_000);
    expect(res.breakdown.penalties).toBe(0);
  });

  it('detects tare fraud anomalies (>3% variance) and slashes honesty score with flag', () => {
    // Deliveries with heavy tare (e.g. wet jute bags weighing 1.1kg - 1.2kg instead of 1.0kg)
    const deliveries = [
      {
        delivery_id: 'd1',
        timestamp: 1,
        net_kg: 100,
        tare_kg: 1.15,
        standard_tare_kg: 1.0,
        grade: 'B' as const,
      },
      {
        delivery_id: 'd2',
        timestamp: 2,
        net_kg: 110,
        tare_kg: 1.18,
        standard_tare_kg: 1.0,
        grade: 'B' as const,
      },
      {
        delivery_id: 'd3',
        timestamp: 3,
        net_kg: 95,
        tare_kg: 1.2,
        standard_tare_kg: 1.0,
        grade: 'B' as const,
      },
      {
        delivery_id: 'd4',
        timestamp: 4,
        net_kg: 105,
        tare_kg: 1.12,
        standard_tare_kg: 1.0,
        grade: 'B' as const,
      },
    ];

    const profile: FarmerCreditProfile = {
      farmer_id: 'farmer_fraud_01',
      deliveries,
      farm_capital: {
        verified_parcel: false,
        acreage: 1.0,
        tree_count: 200,
        average_tree_age_years: 4,
      },
      loan_history: {
        total_loans_issued: 1,
        loans_repaid_on_time: 1,
        historical_defaults_count: 0,
        current_overdue_balance: 0,
      },
    };

    const res = calculateAgroIdScore(profile);
    expect(res.flags).toContain('TARE_FRAUD_ANOMALY');
    expect(res.breakdown.tare_honesty_and_quality_score).toBeLessThanOrEqual(50);
  });

  it('applies severe penalty for historical defaults and overdue balances', () => {
    const deliveries = [
      {
        delivery_id: 'd1',
        timestamp: 1,
        net_kg: 50,
        tare_kg: 1.0,
        standard_tare_kg: 1.0,
        grade: 'C' as const,
      },
    ];

    const profile: FarmerCreditProfile = {
      farmer_id: 'farmer_default_01',
      deliveries,
      farm_capital: {
        verified_parcel: false,
        acreage: 0.5,
        tree_count: 100,
        average_tree_age_years: 28, // old declining trees
      },
      loan_history: {
        total_loans_issued: 2,
        loans_repaid_on_time: 0,
        historical_defaults_count: 1,
        current_overdue_balance: 150_000,
      },
    };

    const res = calculateAgroIdScore(profile);
    expect(res.flags).toContain('HISTORICAL_DEFAULT_PENALTY');
    expect(res.flags).toContain('ACTIVE_OVERDUE_BALANCE');
    expect(res.breakdown.penalties).toBe(200); // 150 + 50
    expect(res.total_score).toBeLessThan(450);
    expect(res.max_credit_limit_tzs).toBeLessThanOrEqual(250_000);
  });

  it('guarantees score is bounded strictly within [300, 850]', () => {
    const catastrophicProfile: FarmerCreditProfile = {
      farmer_id: 'farmer_worst_01',
      deliveries: [
        {
          delivery_id: 'd1',
          timestamp: 1,
          net_kg: 10,
          tare_kg: 5.0,
          standard_tare_kg: 1.0,
          grade: 'C',
        },
      ],
      farm_capital: {
        verified_parcel: false,
        acreage: 0.1,
        tree_count: 10,
        average_tree_age_years: 40,
      },
      loan_history: {
        total_loans_issued: 5,
        loans_repaid_on_time: 0,
        historical_defaults_count: 3,
        current_overdue_balance: 500_000,
      },
    };

    const res = calculateAgroIdScore(catastrophicProfile);
    expect(res.total_score).toBe(300); // lower clamp
    expect(res.tier).toBe('D');
    expect(res.max_credit_limit_tzs).toBe(0);
  });
});
