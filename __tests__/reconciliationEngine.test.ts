/**
 * RillField — Enterprise Cooperative Ledger & Reconciliation Engine Tests
 *
 * Beachhead: Kenya Coffee Cooperatives (Othaya, Gatugi, Nyeri, Embu)
 * Tests multi-channel telco statement ingestion (Safaricom M-Pesa B2C, Airtel Money, PawaPay),
 * exact 1:1 matching, fuzzy matching on farmer name variations and timestamp skew,
 * and detection of all discrepancy classifications:
 *   - MATCHED
 *   - UNMATCHED_STATEMENT_ROW (off-book / fraud alert)
 *   - UNSETTLED_INTAKE (pending callback / telco failure)
 *   - AMOUNT_MISMATCH
 *   - DUPLICATE_DISBURSEMENT
 *   - FLOAT_LOW (liquidity buffer alert)
 */

import {
  ReconciliationEngine,
  reconcileStatements,
  parseSafaricomCsv,
  parseAirtelCsv,
  parsePawaPayCsv,
  parseStatementCsv,
  normalizePhone,
  calculateNameSimilarity,
  isWithinDateTolerance,
  StatementRecord,
  LocalIntakeRecord,
} from '../lib/finance/reconciliationEngine';

describe('Cooperative Ledger & Reconciliation Engine', () => {
  // Sample Safaricom M-Pesa B2C Statement CSV
  const SAMPLE_SAFARICOM_CSV = `Receipt No.,Completion Time,Details,Transaction Status,Paid In,Withdrawn,Balance,Other Party Info
SJH8765432,2026-11-10 14:32:10,"Business Payment to 254712345678 - Zawadi Otieno",Completed,,11000.00,89000.00,"254712345678 - Zawadi Otieno"
SJH8765433,2026-11-10 14:35:22,"Business Payment to 254722334455 - Maina Ndungu",Completed,,2750.00,86250.00,"254722334455 - Maina Ndungu"
SJH8765434,2026-11-10 14:40:05,"Business Payment to 254799887766 - Wanjiku Mwangi",Completed,,15400.00,70850.00,"254799887766 - Wanjiku Mwangi"
SJH8765435,2026-11-10 15:15:00,"Business Payment to 254733445566 - Unknown Cashier Out",Completed,,25000.00,45850.00,"254733445566 - Unknown Cashier Out"`;

  describe('1. Multi-Provider CSV Parser', () => {
    it('correctly parses standard Safaricom M-Pesa B2C CSV statements', () => {
      const records = parseSafaricomCsv(SAMPLE_SAFARICOM_CSV);
      expect(records).toHaveLength(4);

      const first = records[0];
      expect(first.receiptNo).toBe('SJH8765432');
      expect(first.completionTime).toBe('2026-11-10 14:32:10');
      expect(first.status).toBe('Completed');
      expect(first.withdrawn).toBe(11000);
      expect(first.balance).toBe(89000);
      expect(first.recipientPhone).toBe('254712345678');
      expect(first.recipientName).toBe('Zawadi Otieno');
      expect(first.provider).toBe('MPESA_B2C');
    });

    it('handles commas, currency prefixes, and whitespace inside CSV quotes', () => {
      const csvWithCommas = `"Receipt No.","Completion Time","Details","Transaction Status","Paid In","Withdrawn","Balance","Other Party Info"
"QL99228811","2026-11-10 10:00:00","Business Payment to 254712999888 - Kamau, John","Completed","","14,500.50","120,000.00","254712999888 - Kamau, John"`;

      const records = parseSafaricomCsv(csvWithCommas);
      expect(records).toHaveLength(1);
      expect(records[0].receiptNo).toBe('QL99228811');
      expect(records[0].withdrawn).toBe(14500.5);
      expect(records[0].balance).toBe(120000);
      expect(records[0].recipientPhone).toBe('254712999888');
      expect(records[0].recipientName).toContain('Kamau');
    });

    it('parses Airtel Money B2C statement format', () => {
      const airtelCsv = `Transaction ID,Date & Time,Description,Status,Debit,Balance,Beneficiary Phone,Beneficiary Name
AIR-112233,2026-11-10 11:20:00,Bulk Farmer Payout,Completed,7500.00,65000.00,0733123456,Juma Mndeme
AIR-112234,2026-11-10 11:22:00,Bulk Farmer Payout,Completed,3200.00,61800.00,0733987654,Amina Hassan`;

      const records = parseAirtelCsv(airtelCsv);
      expect(records).toHaveLength(2);
      expect(records[0].receiptNo).toBe('AIR-112233');
      expect(records[0].withdrawn).toBe(7500);
      expect(records[0].balance).toBe(65000);
      expect(records[0].recipientPhone).toBe('254733123456');
      expect(records[0].recipientName).toBe('Juma Mndeme');
      expect(records[0].provider).toBe('AIRTEL_MONEY');
    });

    it('parses PawaPay aggregator B2C statement format', () => {
      const pawaPayCsv = `payoutId,timestamp,status,amount,balance,msisdn,recipientName
PAWA-99001,2026-11-10T12:00:00Z,COMPLETED,9800.00,210000.00,254711223344,Grace Muthoni
PAWA-99002,2026-11-10T12:05:00Z,COMPLETED,4300.00,205700.00,254711556677,Peter Njoroge`;

      const records = parsePawaPayCsv(pawaPayCsv);
      expect(records).toHaveLength(2);
      expect(records[0].receiptNo).toBe('PAWA-99001');
      expect(records[0].withdrawn).toBe(9800);
      expect(records[0].balance).toBe(210000);
      expect(records[0].recipientPhone).toBe('254711223344');
      expect(records[0].recipientName).toBe('Grace Muthoni');
      expect(records[0].provider).toBe('PAWAPAY');
    });

    it('auto-detects statement format with parseStatementCsv', () => {
      const safaricom = parseStatementCsv(SAMPLE_SAFARICOM_CSV);
      expect(safaricom[0].provider).toBe('MPESA_B2C');

      const pawaPayCsv = `payoutId,timestamp,status,amount,balance,msisdn\nPAWA-01,2026-11-10T12:00:00Z,COMPLETED,1000,50000,254711223344`;
      const pawa = parseStatementCsv(pawaPayCsv);
      expect(pawa[0].provider).toBe('PAWAPAY');
    });
  });

  describe('2. Phone Normalization & Date Tolerance Helpers', () => {
    it('normalizes Kenyan regional formats to international MSISDN 254...', () => {
      expect(normalizePhone('0712345678')).toBe('254712345678');
      expect(normalizePhone('+254712345678')).toBe('254712345678');
      expect(normalizePhone('254712345678')).toBe('254712345678');
      expect(normalizePhone('0112345678')).toBe('254112345678');
      expect(normalizePhone('+254 (0) 712-345-678')).toBe('254712345678');
    });

    it('validates date skew within specified tolerance window', () => {
      const timeA = '2026-11-10 14:00:00';
      const timeB = '2026-11-10 14:45:00';
      const timeFar = '2026-11-12 14:00:00';

      expect(isWithinDateTolerance(timeA, timeB, 60)).toBe(true);
      expect(isWithinDateTolerance(timeA, timeB, 30)).toBe(false);
      expect(isWithinDateTolerance(timeA, timeFar, 1440)).toBe(false);
    });
  });

  describe('3. Fuzzy Name Matching', () => {
    it('matches names with honorific prefixes (MAMA, BABA, MR, MRS, DR)', () => {
      const score1 = calculateNameSimilarity('MAMA ZAWADI OTIENO', 'ZAWADI OTIENO');
      expect(score1).toBeGreaterThanOrEqual(0.95);

      const score2 = calculateNameSimilarity('DR. JOHN KIPROTICH', 'JOHN KIPROTICH');
      expect(score2).toBeGreaterThanOrEqual(0.95);

      const score3 = calculateNameSimilarity('BABA CHEGE', 'CHEGE');
      expect(score3).toBeGreaterThanOrEqual(0.9);
    });

    it('matches transposed and rearranged word orders', () => {
      const score = calculateNameSimilarity('OTIENO ZAWADI', 'ZAWADI OTIENO');
      expect(score).toBe(1.0);
    });

    it('matches abbreviations and middle names', () => {
      const score = calculateNameSimilarity('WANJIKU MWANGI', 'WANJIKU M.');
      expect(score).toBeGreaterThanOrEqual(0.75);
    });

    it('returns low score for completely distinct farmer names', () => {
      const score = calculateNameSimilarity('ZAWADI OTIENO', 'MAINA NDUNGU');
      expect(score).toBeLessThan(0.4);
    });
  });

  describe('4. Exact Matching (Transaction ID & Phone + Amount)', () => {
    it('matches 1:1 on exact M-Pesa transaction ID / receipt number', () => {
      const statementRecords: StatementRecord[] = [
        {
          receiptNo: 'SJH8765432',
          completionTime: '2026-11-10 14:32:10',
          details: 'Business Payment to 254712345678',
          status: 'Completed',
          paidIn: 0,
          withdrawn: 11000,
          balance: 89000,
          recipientPhone: '254712345678',
          recipientName: 'Zawadi Otieno',
          provider: 'MPESA_B2C',
        },
      ];

      const intakeRecords: LocalIntakeRecord[] = [
        {
          ticketId: 'DEL-2026-001',
          farmerMemberNumber: 'MBR-1042',
          farmerName: 'Zawadi Otieno',
          farmerPhone: '0712345678',
          grossWeightKg: 101.5,
          tareWeightKg: 1.5,
          netWeightKg: 100,
          advanceAmountKes: 11000,
          disbursedLocally: true,
          transactionId: 'SJH8765432',
          timestamp: '2026-11-10 14:30:00',
        },
      ];

      const report = reconcileStatements({ statementRecords, intakeRecords });

      expect(report.matchedCount).toBe(1);
      expect(report.discrepancyCount).toBe(0);
      expect(report.matchedItems[0].classification).toBe('MATCHED');
      expect(report.matchedItems[0].statementRecord?.receiptNo).toBe('SJH8765432');
      expect(report.matchedItems[0].intakeRecord?.ticketId).toBe('DEL-2026-001');
      expect(report.matchedItems[0].varianceKes).toBe(0);
      expect(report.netVarianceKes).toBe(0);
    });

    it('matches 1:1 on phone + amount + timestamp skew when transaction ID is unset', () => {
      const statementRecords: StatementRecord[] = [
        {
          receiptNo: 'SJH8765433',
          completionTime: '2026-11-10 14:35:22',
          details: 'Business Payment',
          status: 'Completed',
          paidIn: 0,
          withdrawn: 2750,
          balance: 86250,
          recipientPhone: '254722334455',
          recipientName: 'Maina Ndungu',
          provider: 'MPESA_B2C',
        },
      ];

      const intakeRecords: LocalIntakeRecord[] = [
        {
          ticketId: 'DEL-2026-002',
          farmerMemberNumber: 'MBR-1045',
          farmerName: 'Maina Ndungu',
          farmerPhone: '0722334455', // Local 07... vs Statement 254...
          netWeightKg: 50,
          advanceAmountKes: 2750,
          disbursedLocally: true,
          // transactionId omitted
          timestamp: '2026-11-10 14:20:00',
        },
      ];

      const report = reconcileStatements({ statementRecords, intakeRecords });

      expect(report.matchedCount).toBe(1);
      expect(report.discrepancyCount).toBe(0);
      expect(report.matchedItems[0].classification).toBe('MATCHED');
      expect(report.matchedItems[0].intakeRecord?.ticketId).toBe('DEL-2026-002');
    });
  });

  describe('5. Fuzzy Matching on Name Variations', () => {
    it('matches local ticket with "ZAWADI OTIENO" against statement "MAMA ZAWADI OTIENO"', () => {
      const statementRecords: StatementRecord[] = [
        {
          receiptNo: 'SJH9990001',
          completionTime: '2026-11-10 14:00:00',
          details: 'Business Payment',
          status: 'Completed',
          paidIn: 0,
          withdrawn: 11000,
          balance: 85000,
          recipientPhone: '254799000000',
          recipientName: 'MAMA ZAWADI OTIENO',
          provider: 'MPESA_B2C',
        },
      ];

      const intakeRecords: LocalIntakeRecord[] = [
        {
          ticketId: 'DEL-2026-003',
          farmerMemberNumber: 'MBR-1042',
          farmerName: 'Zawadi Otieno',
          farmerPhone: '0799000000',
          advanceAmountKes: 11000,
          disbursedLocally: true,
          timestamp: '2026-11-10 13:50:00',
        },
      ];

      const report = reconcileStatements({ statementRecords, intakeRecords });

      expect(report.matchedCount).toBe(1);
      expect(report.matchedItems[0].classification).toBe('MATCHED');
      expect(report.matchedItems[0].matchedScore).toBeGreaterThanOrEqual(0.75);
      expect(report.discrepancyCount).toBe(0);
    });
  });

  describe('6. Discrepancy Classification Suite', () => {
    it('classifies UNMATCHED_STATEMENT_ROW when telco disbursed money with no weighbridge ticket', () => {
      const statementRecords: StatementRecord[] = [
        {
          receiptNo: 'FRAUD-888',
          completionTime: '2026-11-10 16:00:00',
          details: 'Off-book manual cashier payout',
          status: 'Completed',
          paidIn: 0,
          withdrawn: 15000,
          balance: 70000,
          recipientPhone: '254700999888',
          recipientName: 'Unknown Recipient',
          provider: 'MPESA_B2C',
        },
      ];

      const intakeRecords: LocalIntakeRecord[] = []; // Zero tickets

      const report = reconcileStatements({ statementRecords, intakeRecords });

      expect(report.matchedCount).toBe(0);
      expect(report.discrepancyCount).toBe(1);

      const disc = report.discrepancies[0];
      expect(disc.classification).toBe('UNMATCHED_STATEMENT_ROW');
      expect(disc.varianceKes).toBe(15000);
      expect(disc.statementRecord?.receiptNo).toBe('FRAUD-888');
      expect(disc.reason).toContain('no corresponding weighbridge delivery ticket');
      expect(report.netVarianceKes).toBe(15000);
    });

    it('classifies UNSETTLED_INTAKE when delivery ticket marked disbursed locally is missing from statement', () => {
      const statementRecords: StatementRecord[] = []; // Telco has no record (callback lost or API rejected)

      const intakeRecords: LocalIntakeRecord[] = [
        {
          ticketId: 'DEL-2026-PENDING',
          farmerMemberNumber: 'MBR-2001',
          farmerName: 'Kamau Kariuki',
          farmerPhone: '0711223344',
          advanceAmountKes: 8500,
          disbursedLocally: true,
          timestamp: '2026-11-10 10:00:00',
        },
      ];

      const report = reconcileStatements({ statementRecords, intakeRecords });

      expect(report.matchedCount).toBe(0);
      expect(report.discrepancyCount).toBe(1);

      const disc = report.discrepancies[0];
      expect(disc.classification).toBe('UNSETTLED_INTAKE');
      expect(disc.varianceKes).toBe(-8500);
      expect(disc.intakeRecord?.ticketId).toBe('DEL-2026-PENDING');
      expect(disc.reason).toContain('missing from telco statement');
      expect(report.netVarianceKes).toBe(-8500);
    });

    it('classifies AMOUNT_MISMATCH when telco amount differs from ticket advance', () => {
      const statementRecords: StatementRecord[] = [
        {
          receiptNo: 'SJH-MISMATCH-1',
          completionTime: '2026-11-10 14:00:00',
          details: 'Business Payment',
          status: 'Completed',
          paidIn: 0,
          withdrawn: 10000, // Telco sent 10,000 KES
          balance: 80000,
          recipientPhone: '254712345678',
          recipientName: 'Zawadi Otieno',
          provider: 'MPESA_B2C',
        },
      ];

      const intakeRecords: LocalIntakeRecord[] = [
        {
          ticketId: 'DEL-2026-100',
          farmerMemberNumber: 'MBR-1042',
          farmerName: 'Zawadi Otieno',
          farmerPhone: '0712345678',
          advanceAmountKes: 11000, // Ticket recorded 11,000 KES (shortfall of 1,000 KES)
          disbursedLocally: true,
          transactionId: 'SJH-MISMATCH-1',
          timestamp: '2026-11-10 13:58:00',
        },
      ];

      const report = reconcileStatements({ statementRecords, intakeRecords });

      expect(report.matchedCount).toBe(0);
      expect(report.discrepancyCount).toBe(1);

      const disc = report.discrepancies[0];
      expect(disc.classification).toBe('AMOUNT_MISMATCH');
      expect(disc.varianceKes).toBe(-1000); // 10000 - 11000
      expect(disc.reason).toContain('differs from ticket advance');
    });

    it('classifies DUPLICATE_DISBURSEMENT when multiple telco debits occur for the same ticket', () => {
      const statementRecords: StatementRecord[] = [
        {
          receiptNo: 'DUP-1',
          completionTime: '2026-11-10 14:00:00',
          details: 'First Payout',
          status: 'Completed',
          paidIn: 0,
          withdrawn: 5000,
          balance: 90000,
          recipientPhone: '254722111222',
          recipientName: 'David Kimani',
          provider: 'MPESA_B2C',
        },
        {
          receiptNo: 'DUP-2',
          completionTime: '2026-11-10 14:03:00',
          details: 'Accidental Re-try Payout',
          status: 'Completed',
          paidIn: 0,
          withdrawn: 5000, // Double withdrawal
          balance: 85000,
          recipientPhone: '254722111222',
          recipientName: 'David Kimani',
          provider: 'MPESA_B2C',
        },
      ];

      const intakeRecords: LocalIntakeRecord[] = [
        {
          ticketId: 'DEL-SINGLE-01',
          farmerMemberNumber: 'MBR-901',
          farmerName: 'David Kimani',
          farmerPhone: '0722111222',
          advanceAmountKes: 5000,
          disbursedLocally: true,
          timestamp: '2026-11-10 13:55:00',
        },
      ];

      const report = reconcileStatements({ statementRecords, intakeRecords });

      expect(report.matchedCount).toBe(1);
      expect(report.discrepancyCount).toBe(1);

      const dupDisc = report.discrepancies.find(
        (d) => d.classification === 'DUPLICATE_DISBURSEMENT'
      );
      expect(dupDisc).toBeDefined();
      expect(dupDisc?.statementRecord?.receiptNo).toBe('DUP-2');
      expect(dupDisc?.intakeRecord?.ticketId).toBe('DEL-SINGLE-01');
      expect(dupDisc?.varianceKes).toBe(5000);
      expect(dupDisc?.reason).toContain('Duplicate disbursement detected');
    });

    it('classifies FLOAT_LOW and triggers floatWarning when running balance drops below 50,000 KES threshold', () => {
      const statementRecords: StatementRecord[] = [
        {
          receiptNo: 'FLT-001',
          completionTime: '2026-11-10 16:30:00',
          details: 'Payout',
          status: 'Completed',
          paidIn: 0,
          withdrawn: 10000,
          balance: 38500, // < 50,000 KES threshold!
          recipientPhone: '254711000111',
          recipientName: 'Sarah Chebet',
          provider: 'MPESA_B2C',
        },
      ];

      const intakeRecords: LocalIntakeRecord[] = [
        {
          ticketId: 'DEL-FLT-1',
          farmerName: 'Sarah Chebet',
          farmerPhone: '0711000111',
          advanceAmountKes: 10000,
          disbursedLocally: true,
          timestamp: '2026-11-10 16:25:00',
        },
      ];

      const report = reconcileStatements({ statementRecords, intakeRecords });

      // The payment itself matches
      expect(report.matchedCount).toBe(1);

      // But a FLOAT_LOW alert is generated
      const floatAlert = report.discrepancies.find((d) => d.classification === 'FLOAT_LOW');
      expect(floatAlert).toBeDefined();
      expect(floatAlert?.statementRecord?.balance).toBe(38500);

      // Summary floatWarning
      expect(report.floatWarning.triggered).toBe(true);
      expect(report.floatWarning.lowestBalanceKes).toBe(38500);
      expect(report.floatWarning.thresholdKes).toBe(50000);
      expect(report.floatWarning.warningMessage).toContain(
        'Statement running balance dropped to KES 38,500'
      );
    });

    it('supports custom float safety thresholds (e.g. 100,000 KES)', () => {
      const statementRecords: StatementRecord[] = [
        {
          receiptNo: 'FLT-CUSTOM-1',
          completionTime: '2026-11-10 17:00:00',
          details: 'Payout',
          status: 'Completed',
          paidIn: 0,
          withdrawn: 5000,
          balance: 75000, // Above default 50k, but below custom 100k
          recipientPhone: '254712000000',
          recipientName: 'Peter Otieno',
          provider: 'MPESA_B2C',
        },
      ];

      const engine = new ReconciliationEngine({ floatThresholdKes: 100000 });
      const report = engine.reconcile({
        statementRecords,
        intakeRecords: [],
        options: { floatThresholdKes: 100000 },
      });

      expect(report.floatWarning.triggered).toBe(true);
      expect(report.floatWarning.thresholdKes).toBe(100000);
      expect(report.floatWarning.lowestBalanceKes).toBe(75000);
    });
  });

  describe('7. End-to-End Batch Reconciliation with Raw CSV', () => {
    it('executes full multi-ticket reconciliation from raw Safaricom CSV input', () => {
      const intakeRecords = [
        {
          ticketId: 'WB-GATUGI-01',
          farmerName: 'Zawadi Otieno',
          farmerPhone: '0712345678',
          advanceAmountKes: 11000,
          disbursedLocally: true,
          timestamp: '2026-11-10 14:30:00',
        },
        {
          ticketId: 'WB-GATUGI-02',
          farmerName: 'Maina Ndungu',
          farmerPhone: '0722334455',
          advanceAmountKes: 2750,
          disbursedLocally: true,
          timestamp: '2026-11-10 14:32:00',
        },
        {
          ticketId: 'WB-GATUGI-03',
          farmerName: 'Wanjiku Mwangi',
          farmerPhone: '0799887766',
          advanceAmountKes: 15400,
          disbursedLocally: true,
          timestamp: '2026-11-10 14:38:00',
        },
        {
          ticketId: 'WB-GATUGI-04',
          farmerName: 'Unsettled Farmer Chege',
          farmerPhone: '0711001122',
          advanceAmountKes: 4500,
          disbursedLocally: true,
          timestamp: '2026-11-10 15:00:00',
        },
      ];

      const report = reconcileStatements({
        statementRecords: SAMPLE_SAFARICOM_CSV,
        intakeRecords,
        options: { floatThresholdKes: 50000 },
      });

      // 3 matched (Zawadi, Maina, Wanjiku)
      expect(report.matchedCount).toBe(3);

      // Statement row 4 is an unmatched payout (25,000 KES to Unknown Cashier Out)
      const unmatchedRow = report.discrepancies.find(
        (d) => d.classification === 'UNMATCHED_STATEMENT_ROW'
      );
      expect(unmatchedRow).toBeDefined();
      expect(unmatchedRow?.statementRecord?.withdrawn).toBe(25000);

      // Ticket 4 (Chege) is unsettled intake (4,500 KES)
      const unsettledTicket = report.discrepancies.find(
        (d) => d.classification === 'UNSETTLED_INTAKE'
      );
      expect(unsettledTicket).toBeDefined();
      expect(unsettledTicket?.intakeRecord?.ticketId).toBe('WB-GATUGI-04');

      // Balance in row 4 dropped to 45,850 KES (< 50,000 KES)
      const floatDisc = report.discrepancies.find((d) => d.classification === 'FLOAT_LOW');
      expect(floatDisc).toBeDefined();
      expect(report.floatWarning.triggered).toBe(true);
      expect(report.floatWarning.lowestBalanceKes).toBe(45850);

      // Metrics validation
      // Total statement withdrawn = 11000 + 2750 + 15400 + 25000 = 54150
      expect(report.totalStatementDisbursed).toBe(54150);
      // Total intake advance = 11000 + 2750 + 15400 + 4500 = 33650
      expect(report.totalIntakeAdvance).toBe(33650);
      // Net variance = 54150 - 33650 = 20500
      expect(report.netVarianceKes).toBe(20500);
      expect(report.summary.matchedCount).toBe(3);
    });
  });
});
