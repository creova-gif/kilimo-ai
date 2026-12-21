/**
 * RillField — Cooperative Reconciliation & Review Card
 *
 * Implements Track 3 of Step C:
 *   - Comprehensive Telco M-Pesa / Bank Statement vs Cooperative Weighbridge Intake Reconciliation
 *   - KPI Metric Ribbon:
 *       • Match Rate (% Matched with ticket count)
 *       • Total Telco Disbursed (KES)
 *       • Unresolved Discrepancies (Alerts count badge & net variance)
 *       • Float Health (Green "Adequate" or Red pulse "Critical Float < 50k KES")
 *   - Discrepancy Action List with quick single-tap resolution buttons:
 *       • Approve Adjustment
 *       • Flag for Audit
 *       • Retry Payout
 *   - Statement Ingestion Upload trigger
 *   - Fully accessible with deterministic testIDs
 */

import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  UploadCloud,
  TrendingUp,
  RefreshCw as _RefreshCw,
  Scale,
  FileCheck,
  RotateCcw,
  Flag,
  ArrowRight as _ArrowRight,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { COLORS, withAlpha } from '../../constants/Theme';

export type DiscrepancyResolution = 'APPROVE_ADJUSTMENT' | 'FLAG_FOR_AUDIT' | 'RETRY_PAYOUT';

export type FloatHealthStatus = 'ADEQUATE' | 'CRITICAL' | 'WARNING' | 'HEALTHY' | string;

export interface ReconciliationReportMetrics {
  totalDisbursed: number;
  totalIntake: number;
  matchedCount: number;
  discrepancyCount: number;
  netVariance: number;
  floatStatus: FloatHealthStatus;
  floatBalance?: number;
  matchRate?: number;
  currency?: string;
  batchId?: string;
  reconciledAt?: string;
}

export interface DiscrepancyItem {
  id?: string;
  discrepancyId?: string;
  ticketNumber: string;
  farmerName: string;
  expectedAmount: number;
  actualAmount: number;
  discrepancyType:
    | 'AMOUNT_MISMATCH'
    | 'MISSING_STATEMENT'
    | 'DUPLICATE_PAYOUT'
    | 'UNMATCHED_TELCO'
    | 'TIMED_OUT'
    | string;
  status: 'OPEN' | 'RESOLVED' | 'FLAGGED' | 'AUDIT_PENDING' | 'RETRYING' | string;
  variance?: number;
  resolvedAction?: DiscrepancyResolution;
  telcoRef?: string;
  date?: string;
  [key: string]: any;
}

export interface ReconciliationReviewCardProps {
  reconciliationReport: ReconciliationReportMetrics;
  discrepancies: DiscrepancyItem[];
  onResolveDiscrepancy: (discrepancyId: string, resolution: DiscrepancyResolution) => void;
  onUploadStatement?: () => void;
  testID?: string;
}

export const ReconciliationReviewCard: React.FC<ReconciliationReviewCardProps> = ({
  reconciliationReport,
  discrepancies,
  onResolveDiscrepancy,
  onUploadStatement,
  testID = 'reconciliation-card',
}) => {
  const currency = reconciliationReport.currency || 'KES';

  // Compute Match Rate percentage
  const matchRateDisplay = useMemo(() => {
    if (typeof reconciliationReport.matchRate === 'number') {
      return `${reconciliationReport.matchRate.toFixed(1)}% Matched`;
    }
    const total = reconciliationReport.matchedCount + reconciliationReport.discrepancyCount;
    if (total === 0) return '100.0% Matched';
    const rate = (reconciliationReport.matchedCount / total) * 100;
    return `${rate.toFixed(1)}% Matched`;
  }, [reconciliationReport]);

  // Compute Float Status text and style state
  const isFloatCritical = useMemo(() => {
    const status = (reconciliationReport.floatStatus || '').toUpperCase();
    if (status === 'CRITICAL' || status.includes('CRITICAL') || status.includes('< 50K')) {
      return true;
    }
    if (
      typeof reconciliationReport.floatBalance === 'number' &&
      reconciliationReport.floatBalance < 50000
    ) {
      return true;
    }
    return false;
  }, [reconciliationReport.floatStatus, reconciliationReport.floatBalance]);

  const floatStatusText = useMemo(() => {
    if (isFloatCritical) {
      return 'Critical Float < 50k KES';
    }
    if (
      reconciliationReport.floatStatus === 'ADEQUATE' ||
      reconciliationReport.floatStatus === 'HEALTHY'
    ) {
      return 'Adequate';
    }
    return reconciliationReport.floatStatus || 'Adequate';
  }, [isFloatCritical, reconciliationReport.floatStatus]);

  const triggerHaptic = (style: 'light' | 'medium' | 'heavy' = 'light') => {
    if (Platform.OS !== 'web') {
      const feedback =
        style === 'heavy'
          ? Haptics.ImpactFeedbackStyle.Heavy
          : style === 'medium'
            ? Haptics.ImpactFeedbackStyle.Medium
            : Haptics.ImpactFeedbackStyle.Light;
      void Haptics.impactAsync(feedback);
    }
  };

  const handleAction = (itemId: string, resolution: DiscrepancyResolution) => {
    triggerHaptic(resolution === 'FLAG_FOR_AUDIT' ? 'heavy' : 'medium');
    onResolveDiscrepancy(itemId, resolution);
  };

  return (
    <View testID={testID} style={styles.cardContainer}>
      {/* Header with Title and Upload Statement Trigger */}
      <View style={styles.headerRow}>
        <View style={styles.headerTextGroup}>
          <View style={styles.titleWithBadge}>
            <Text style={styles.cardTitle}>Cooperative Reconciliation</Text>
            <View style={styles.reconciledPill}>
              <ShieldCheck size={12} color={COLORS.brandPrimary} />
              <Text style={styles.reconciledPillText}>Telco Verified</Text>
            </View>
          </View>
          <Text style={styles.cardSubTitle}>Weighbridge Intake vs. M-Pesa B2C Bank Dispatches</Text>
        </View>

        {onUploadStatement && (
          <TouchableOpacity
            testID="upload-statement-btn"
            style={styles.uploadBtn}
            onPress={() => {
              triggerHaptic('medium');
              onUploadStatement();
            }}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Upload Telco Statement"
          >
            <UploadCloud size={15} color={COLORS.bgDark} />
            <Text style={styles.uploadBtnText}>Upload Statement</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* KPI Metric Ribbon */}
      <View style={styles.kpiRibbonGrid}>
        {/* Match Rate KPI */}
        <View testID="match-rate-kpi" style={styles.kpiItemCard}>
          <View style={styles.kpiHeaderRow}>
            <Text style={styles.kpiLabel}>Match Rate</Text>
            <CheckCircle2 size={13} color={COLORS.brandPrimary} />
          </View>
          <Text style={styles.kpiValueHighlight}>{matchRateDisplay}</Text>
          <Text style={styles.kpiMetaText}>
            {reconciliationReport.matchedCount} of{' '}
            {reconciliationReport.matchedCount + reconciliationReport.discrepancyCount} items
          </Text>
        </View>

        {/* Total Telco Disbursed KPI */}
        <View testID="total-disbursed-kpi" style={styles.kpiItemCard}>
          <View style={styles.kpiHeaderRow}>
            <Text style={styles.kpiLabel}>Total Disbursed</Text>
            <TrendingUp size={13} color={COLORS.info} />
          </View>
          <Text style={styles.kpiValueText}>
            {currency} {reconciliationReport.totalDisbursed.toLocaleString()}
          </Text>
          <Text style={styles.kpiMetaText}>
            Intake: {currency} {reconciliationReport.totalIntake.toLocaleString()}
          </Text>
        </View>

        {/* Unresolved Discrepancies KPI */}
        <View testID="unresolved-discrepancies-kpi" style={styles.kpiItemCard}>
          <View style={styles.kpiHeaderRow}>
            <Text style={styles.kpiLabel}>Discrepancies</Text>
            {reconciliationReport.discrepancyCount > 0 ? (
              <AlertTriangle size={13} color={COLORS.amber[500]} />
            ) : (
              <CheckCircle2 size={13} color={COLORS.brandPrimary} />
            )}
          </View>
          <View style={styles.discrepancyBadgeWrap}>
            <Text
              style={[
                styles.discrepancyBadgeText,
                reconciliationReport.discrepancyCount > 0
                  ? styles.discrepancyAlert
                  : styles.discrepancyClean,
              ]}
            >
              {reconciliationReport.discrepancyCount}{' '}
              {reconciliationReport.discrepancyCount === 1 ? 'Alert' : 'Alerts'}
            </Text>
          </View>
          <Text style={styles.kpiMetaText}>
            Variance: {reconciliationReport.netVariance >= 0 ? '+' : '-'}
            {currency} {Math.abs(reconciliationReport.netVariance).toLocaleString()}
          </Text>
        </View>

        {/* Float Health KPI */}
        <View style={styles.kpiItemCard}>
          <View style={styles.kpiHeaderRow}>
            <Text style={styles.kpiLabel}>Float Health</Text>
            <Scale size={13} color={isFloatCritical ? COLORS.red[500] : COLORS.brandPrimary} />
          </View>
          <View
            testID="float-status-badge"
            style={[
              styles.floatBadge,
              isFloatCritical ? styles.floatBadgeCritical : styles.floatBadgeAdequate,
            ]}
          >
            {isFloatCritical ? (
              <AlertTriangle size={12} color={COLORS.cardLight} />
            ) : (
              <CheckCircle2 size={12} color={COLORS.brandPrimary} />
            )}
            <Text
              style={[
                styles.floatBadgeText,
                isFloatCritical ? styles.floatTextCritical : styles.floatTextAdequate,
              ]}
            >
              {floatStatusText}
            </Text>
          </View>
          <Text style={styles.kpiMetaText}>
            {isFloatCritical ? 'Reserve low — Top up float' : 'B2C balance sufficient'}
          </Text>
        </View>
      </View>

      {/* Discrepancy Action List Section */}
      <View style={styles.discrepancySection}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionTitleWrap}>
            <Text style={styles.sectionTitle}>Discrepancy Review Queue</Text>
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{discrepancies.length}</Text>
            </View>
          </View>
          <Text style={styles.sectionSubText}>Audit trail & instant settlement adjustments</Text>
        </View>

        {discrepancies.length === 0 ? (
          <View style={styles.emptyStateBox}>
            <CheckCircle2 size={24} color={COLORS.brandPrimary} />
            <Text style={styles.emptyStateTitle}>All Records Reconciled</Text>
            <Text style={styles.emptyStateSub}>
              Zero variances detected between scale tare logs and telco disbursements.
            </Text>
          </View>
        ) : (
          <View style={styles.discrepancyList}>
            {discrepancies.map((item) => {
              const itemId = item.id || item.discrepancyId || item.ticketNumber;
              const varianceAmount =
                typeof item.variance === 'number'
                  ? item.variance
                  : item.actualAmount - item.expectedAmount;
              const isResolved =
                item.status === 'RESOLVED' ||
                item.resolvedAction === 'APPROVE_ADJUSTMENT' ||
                item.resolvedAction === 'FLAG_FOR_AUDIT' ||
                item.resolvedAction === 'RETRY_PAYOUT';

              return (
                <View
                  key={itemId}
                  testID={`discrepancy-item-${itemId}`}
                  style={[styles.discrepancyCard, isResolved && styles.discrepancyCardResolved]}
                >
                  {/* Top Row: Ticket Number & Status Pill */}
                  <View style={styles.itemTopRow}>
                    <View style={styles.ticketIdentity}>
                      <Text style={styles.ticketNumberText}>{item.ticketNumber}</Text>
                      <Text style={styles.farmerNameText}>{item.farmerName}</Text>
                    </View>

                    <View style={styles.typeAndStatusWrap}>
                      <View style={styles.typeBadge}>
                        <Text style={styles.typeBadgeText}>
                          {item.discrepancyType.replace(/_/g, ' ')}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.statusBadge,
                          isResolved ? styles.statusResolved : styles.statusOpen,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBadgeText,
                            isResolved ? styles.statusTextResolved : styles.statusTextOpen,
                          ]}
                        >
                          {item.status}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Amount Breakdown Row */}
                  <View style={styles.amountBreakdownRow}>
                    <View style={styles.amountColumn}>
                      <Text style={styles.amountLabel}>Intake Expected</Text>
                      <Text style={styles.amountValue}>
                        {currency} {item.expectedAmount.toLocaleString()}
                      </Text>
                    </View>

                    <View style={styles.amountColumn}>
                      <Text style={styles.amountLabel}>Telco Actual</Text>
                      <Text style={styles.amountValue}>
                        {currency} {item.actualAmount.toLocaleString()}
                      </Text>
                    </View>

                    <View style={styles.amountColumn}>
                      <Text style={styles.amountLabel}>Net Variance</Text>
                      <Text
                        style={[
                          styles.varianceValue,
                          varianceAmount < 0 ? styles.varianceNegative : styles.variancePositive,
                        ]}
                      >
                        {varianceAmount >= 0 ? '+' : '-'}
                        {currency} {Math.abs(varianceAmount).toLocaleString()}
                      </Text>
                    </View>
                  </View>

                  {/* Action Buttons Row */}
                  <View style={styles.actionButtonsRow}>
                    {/* Primary Button: Approve Adjustment (testID: resolve-btn-<id>) */}
                    <TouchableOpacity
                      testID={`resolve-btn-${itemId}`}
                      style={[
                        styles.quickActionBtn,
                        styles.approveBtn,
                        isResolved && styles.actionBtnDisabled,
                      ]}
                      onPress={() => handleAction(itemId, 'APPROVE_ADJUSTMENT')}
                      disabled={isResolved}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityLabel="Approve Adjustment"
                    >
                      <FileCheck size={14} color={COLORS.bgDark} />
                      <Text style={styles.approveBtnText}>Approve Adjustment</Text>
                    </TouchableOpacity>

                    {/* Secondary Button: Flag for Audit */}
                    <TouchableOpacity
                      testID={`resolve-btn-${itemId}-audit`}
                      style={[
                        styles.quickActionBtn,
                        styles.flagBtn,
                        isResolved && styles.actionBtnDisabled,
                      ]}
                      onPress={() => handleAction(itemId, 'FLAG_FOR_AUDIT')}
                      disabled={isResolved}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityLabel="Flag Audit"
                    >
                      <Flag size={13} color={COLORS.amber[500]} />
                      <Text style={styles.flagBtnText}>Flag Audit</Text>
                    </TouchableOpacity>

                    {/* Tertiary Button: Retry Payout */}
                    <TouchableOpacity
                      testID={`resolve-btn-${itemId}-retry`}
                      style={[
                        styles.quickActionBtn,
                        styles.retryBtn,
                        isResolved && styles.actionBtnDisabled,
                      ]}
                      onPress={() => handleAction(itemId, 'RETRY_PAYOUT')}
                      disabled={isResolved}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityLabel="Retry Payout"
                    >
                      <RotateCcw size={13} color={COLORS.slate[400]} />
                      <Text style={styles.retryBtnText}>Retry Payout</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
};

export default ReconciliationReviewCard;

const styles = StyleSheet.create({
  cardContainer: {
    backgroundColor: withAlpha(COLORS.cardDark, 0.85),
    borderRadius: 20,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.25),
    padding: 16,
    marginVertical: 12,
    ...Platform.select({
      web: {
        boxShadow: '0px 8px 24px withAlpha(COLORS.black, 0.4)',
      },
      default: {
        elevation: 4,
        shadowColor: COLORS.black,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
    }),
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
    gap: 12,
    flexWrap: 'wrap',
  },
  headerTextGroup: {
    flex: 1,
    minWidth: 200,
  },
  titleWithBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    color: COLORS.cream[50],
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  reconciledPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.12),
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.3),
  },
  reconciledPillText: {
    color: COLORS.brandPrimary,
    fontSize: 10,
    fontWeight: '700',
  },
  cardSubTitle: {
    color: COLORS.slate[400],
    fontSize: 12,
    marginTop: 2,
  },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.brandPrimary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  uploadBtnText: {
    color: COLORS.bgDark,
    fontSize: 12,
    fontWeight: '800',
  },
  kpiRibbonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 18,
  },
  kpiItemCard: {
    flex: 1,
    minWidth: 130,
    backgroundColor: withAlpha(COLORS.cardLight, 0.04),
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.08),
  },
  kpiHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  kpiLabel: {
    color: COLORS.slate[400],
    fontSize: 11,
    fontWeight: '600',
  },
  kpiValueHighlight: {
    color: COLORS.brandPrimary,
    fontSize: 16,
    fontWeight: '800',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    marginVertical: 2,
  },
  kpiValueText: {
    color: COLORS.cream[50],
    fontSize: 15,
    fontWeight: '800',
    marginVertical: 2,
  },
  kpiMetaText: {
    color: COLORS.slate[500],
    fontSize: 10,
    marginTop: 2,
  },
  discrepancyBadgeWrap: {
    marginVertical: 2,
  },
  discrepancyBadgeText: {
    fontSize: 14,
    fontWeight: '800',
  },
  discrepancyAlert: {
    color: COLORS.amber[500],
  },
  discrepancyClean: {
    color: COLORS.brandPrimary,
  },
  floatBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    alignSelf: 'flex-start',
    marginVertical: 2,
  },
  floatBadgeAdequate: {
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.15),
    borderWidth: 1,
    borderColor: COLORS.brandPrimary,
  },
  floatBadgeCritical: {
    backgroundColor: withAlpha(COLORS.red[500], 0.85),
    borderWidth: 1,
    borderColor: COLORS.red[500],
  },
  floatBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  floatTextAdequate: {
    color: COLORS.brandPrimary,
  },
  floatTextCritical: {
    color: COLORS.cardLight,
  },
  discrepancySection: {
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: withAlpha(COLORS.cardLight, 0.08),
    paddingTop: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    flexWrap: 'wrap',
    gap: 6,
  },
  sectionTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    color: COLORS.cream[50],
    fontSize: 14,
    fontWeight: '700',
  },
  countBadge: {
    backgroundColor: withAlpha(COLORS.amber[500], 0.2),
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.amber[500], 0.4),
  },
  countBadgeText: {
    color: COLORS.amber[500],
    fontSize: 11,
    fontWeight: '800',
  },
  sectionSubText: {
    color: COLORS.slate[500],
    fontSize: 11,
  },
  emptyStateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.05),
    borderRadius: 14,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.15),
    gap: 6,
  },
  emptyStateTitle: {
    color: COLORS.brandPrimary,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
  },
  emptyStateSub: {
    color: COLORS.slate[400],
    fontSize: 11,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  discrepancyList: {
    gap: 10,
  },
  discrepancyCard: {
    backgroundColor: withAlpha(COLORS.black, 0.35),
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.08),
  },
  discrepancyCardResolved: {
    opacity: 0.65,
    borderColor: withAlpha(COLORS.brandPrimary, 0.2),
  },
  itemTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  ticketIdentity: {
    flex: 1,
  },
  ticketNumberText: {
    color: COLORS.brandPrimary,
    fontSize: 13,
    fontWeight: '800',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  farmerNameText: {
    color: COLORS.cream[50],
    fontSize: 13,
    fontWeight: '600',
    marginTop: 1,
  },
  typeAndStatusWrap: {
    alignItems: 'flex-end',
    gap: 4,
  },
  typeBadge: {
    backgroundColor: withAlpha(COLORS.cardLight, 0.08),
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  typeBadgeText: {
    color: COLORS.slate[300],
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  statusOpen: {
    backgroundColor: withAlpha(COLORS.amber[500], 0.15),
    borderWidth: 1,
    borderColor: withAlpha(COLORS.amber[500], 0.3),
  },
  statusResolved: {
    backgroundColor: withAlpha(COLORS.brandPrimary, 0.15),
    borderWidth: 1,
    borderColor: withAlpha(COLORS.brandPrimary, 0.3),
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  statusTextOpen: {
    color: COLORS.amber[500],
  },
  statusTextResolved: {
    color: COLORS.brandPrimary,
  },
  amountBreakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: withAlpha(COLORS.cardLight, 0.03),
    borderRadius: 10,
    padding: 8,
    marginBottom: 10,
  },
  amountColumn: {
    flex: 1,
  },
  amountLabel: {
    color: COLORS.slate[500],
    fontSize: 10,
    fontWeight: '600',
    marginBottom: 2,
  },
  amountValue: {
    color: COLORS.cream[50],
    fontSize: 12,
    fontWeight: '700',
  },
  varianceValue: {
    fontSize: 12,
    fontWeight: '800',
  },
  varianceNegative: {
    color: COLORS.red[500],
  },
  variancePositive: {
    color: COLORS.info,
  },
  actionButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  quickActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  approveBtn: {
    backgroundColor: COLORS.brandPrimary,
    flex: 1.4,
    minWidth: 130,
  },
  approveBtnText: {
    color: COLORS.bgDark,
    fontSize: 11,
    fontWeight: '800',
  },
  flagBtn: {
    backgroundColor: withAlpha(COLORS.amber[500], 0.15),
    borderWidth: 1,
    borderColor: COLORS.amber[500],
    flex: 1,
    minWidth: 90,
  },
  flagBtnText: {
    color: COLORS.amber[500],
    fontSize: 11,
    fontWeight: '700',
  },
  retryBtn: {
    backgroundColor: withAlpha(COLORS.cardLight, 0.06),
    borderWidth: 1,
    borderColor: withAlpha(COLORS.cardLight, 0.15),
    flex: 1,
    minWidth: 95,
  },
  retryBtnText: {
    color: COLORS.slate[300],
    fontSize: 11,
    fontWeight: '700',
  },
  actionBtnDisabled: {
    opacity: 0.4,
  },
});
