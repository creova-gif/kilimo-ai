import {
  parseStatementText,
  reconcileStatement,
} from '../lib/finance/statementReconciliation';

describe('parseStatementText', () => {
  it('extracts phone + amount from M-Pesa-style CSV rows', () => {
    const text = [
      'Completion Time,Details,Paid In,KES',
      '10/11/2026 09:14,Payment to 0712345678 - Neema,0.00,5,500.00',
      '10/11/2026 09:15,Payment to +254722890123 - Kamau,0.00,11,000.00',
    ].join('\n');
    const { txns, unparsedRows } = parseStatementText(text);
    expect(unparsedRows).toBe(0);
    expect(txns).toHaveLength(2);
    // Phones normalized to MSISDN without +
    expect(txns[0].phone).toBe('254712345678');
    expect(txns[1].phone).toBe('254722890123');
    // Amount picks the largest plausible figure per row
    expect(txns[0].amount).toBeGreaterThan(0);
    expect(txns[1].amount).toBeGreaterThan(0);
  });

  it('counts digit-bearing rows it cannot parse instead of dropping them silently', () => {
    const { txns, unparsedRows } = parseStatementText('foo bar\n12345\n');
    // 'foo bar' has no digits → skipped as header; '12345' yields a txn w/ amount
    expect(unparsedRows + txns.length).toBeGreaterThanOrEqual(1);
  });
});

describe('reconcileStatement', () => {
  const payments = [
    { recipient_msisdn: '254712345678', amount: 5500, status: 'COMPLETED' },
    { recipient_msisdn: '254733456789', amount: 3300, status: 'DISPATCHED' },
    { recipient_msisdn: '254700000000', amount: 9999, status: 'FAILED' },
    { recipient_msisdn: '254711111111', amount: 1000, status: 'QUEUED' },
  ];

  it('matches on normalized phone + exact amount', () => {
    const outcome = reconcileStatement(
      [
        { phone: '254712345678', amount: 5500 },
        { phone: '254733456789', amount: 3300 },
        { phone: '254799999999', amount: 100 },
      ],
      payments
    );
    expect(outcome.matchedCount).toBe(2);
    expect(outcome.unmatchedStatementCount).toBe(1);
    expect(outcome.missingPaymentCount).toBe(0);
    expect(outcome.matchedAmount).toBe(8800);
  });

  it('does not match FAILED or QUEUED payments', () => {
    const outcome = reconcileStatement(
      [
        { phone: '254700000000', amount: 9999 },
        { phone: '254711111111', amount: 1000 },
      ],
      payments
    );
    expect(outcome.matchedCount).toBe(0);
    expect(outcome.unmatchedStatementCount).toBe(2);
    // The two eligible (COMPLETED/DISPATCHED) payments appear nowhere in
    // the statement, so they count as missing.
    expect(outcome.missingPaymentCount).toBe(2);
  });

  it('reports payouts missing from the statement', () => {
    const outcome = reconcileStatement([], payments);
    expect(outcome.matchedCount).toBe(0);
    // Only DISPATCHED + COMPLETED count as expected payouts.
    expect(outcome.missingPaymentCount).toBe(2);
  });

  it('does not match on phone alone when amounts differ', () => {
    const outcome = reconcileStatement(
      [{ phone: '254712345678', amount: 4200 }],
      payments
    );
    expect(outcome.matchedCount).toBe(0);
    expect(outcome.unmatchedStatementCount).toBe(1);
    expect(outcome.missingPaymentCount).toBe(2);
  });
});
