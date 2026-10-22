/**
 * Kilimo AI — Enterprise Cooperative Reconciliation & Exporter Sourcing
 *
 * Implements the Kenya coffee cooperative treasurer & exporter view:
 *   - Aggregated intake by Grade 1 Cherry vs Buni
 *   - Outturn conversion: Cherry ➔ Estimated Parchment Coffee (5.5:1 ratio)
 *   - Member Advance Liability calculation (KES)
 *   - Deterministic anomaly detection flagging suspicious out-of-band deliveries
 *   - Exporter multi-cooperative sourcing view
 */

import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  Platform,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  ChevronLeft,
  Scale,
  ShieldCheck,
  TrendingUp,
  AlertTriangle,
  ArrowRight,
  Filter,
  CheckCircle2,
  Package,
  Layers,
  Building,
  Plus,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../../constants/Theme';
import { useKilimoStore } from '../../store/useKilimoStore';
import {
  useEnterpriseStore,
  StaffRole,
  CoffeeGrade,
} from '../../store/useEnterpriseStore';
import PageScaffold, { GlassCard } from '../../components/PageScaffold';

export default function EnterpriseReconciliationScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const language = useKilimoStore((s) => s.language);

  const activeOrgId = useEnterpriseStore((s) => s.activeOrgId);
  const organizations = useEnterpriseStore((s) => s.organizations);
  const deliveries = useEnterpriseStore((s) => s.deliveries);
  const getCoopSummary = useEnterpriseStore((s) => s.getCoopSummary);
  const activeRole = useEnterpriseStore((s) => s.activeRole);
  const setActiveRole = useEnterpriseStore((s) => s.setActiveRole);

  const [selectedGradeFilter, setSelectedGradeFilter] = useState<'all' | CoffeeGrade>('all');

  const activeOrg = useMemo(
    () => organizations.find((o) => o.id === activeOrgId) || organizations[1],
    [organizations, activeOrgId]
  );

  const summary = useMemo(() => getCoopSummary(activeOrgId), [getCoopSummary, activeOrgId, deliveries]);

  const filteredDeliveries = useMemo(() => {
    return deliveries.filter((d) => {
      const matchOrg = d.organizationId === activeOrgId;
      const matchGrade = selectedGradeFilter === 'all' || d.grade === selectedGradeFilter;
      return matchOrg && matchGrade;
    });
  }, [deliveries, activeOrgId, selectedGradeFilter]);

  // Deterministic Anomaly Flagging: Any delivery > 200kg requires verification
  const anomaliesCount = useMemo(() => {
    return deliveries.filter((d) => d.netWeightKg > 200).length;
  }, [deliveries]);

  return (
    <PageScaffold title="" scroll={false}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.headerBar}>
          <TouchableOpacity
            style={[styles.iconBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)' }]}
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <ChevronLeft size={22} color={colors.text} />
          </TouchableOpacity>

          <View style={styles.headerTitleWrap}>
            <Text style={[styles.headerSubTitle, { color: colors.textMute }]}>
              {activeRole === 'exporter_staff' ? 'EXPORTER SOURCING PORTAL' : 'COOPERATIVE TREASURY'}
            </Text>
            <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>
              {activeOrg.name}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.clerkIntakeShortcut}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              router.push('/enterprise/intake');
            }}
          >
            <Plus size={16} color="#080A08" />
            <Text style={styles.clerkIntakeShortcutText}>Intake</Text>
          </TouchableOpacity>
        </View>

        {/* Role Toggle Switcher: Treasurer vs Exporter */}
        <View style={styles.roleToggleRow}>
          <TouchableOpacity
            style={[
              styles.roleToggleTab,
              activeRole === 'treasurer' && styles.roleToggleTabActive,
            ]}
            onPress={() => {
              Haptics.selectionAsync();
              setActiveRole('treasurer');
            }}
          >
            <Text
              style={[
                styles.roleToggleText,
                { color: activeRole === 'treasurer' ? '#FFFFFF' : colors.textMute },
              ]}
            >
              CO-OP TREASURER
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.roleToggleTab,
              activeRole === 'exporter_staff' && styles.roleToggleTabActiveExporter,
            ]}
            onPress={() => {
              Haptics.selectionAsync();
              setActiveRole('exporter_staff');
            }}
          >
            <Text
              style={[
                styles.roleToggleText,
                { color: activeRole === 'exporter_staff' ? '#080A08' : colors.textMute },
              ]}
            >
              EXPORTER SOURCING
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Season Badge */}
          <View style={styles.seasonBadgeRow}>
            <View style={styles.seasonPill}>
              <Text style={styles.seasonPillText}>KENYA MAIN CROP • SEASON 2026/2027</Text>
            </View>
            <Text style={[styles.seasonStatusText, { color: colors.textMute }]}>
              Active Pulping Window
            </Text>
          </View>

          {/* Anomaly Banner if detected */}
          {anomaliesCount > 0 && (
            <View style={styles.anomalyAlertCard}>
              <AlertTriangle size={18} color="#FFB800" />
              <View style={{ flex: 1 }}>
                <Text style={styles.anomalyAlertTitle}>
                  Ukaguzi wa Mavuno Unahitajika ({anomaliesCount} Deliveries)
                </Text>
                <Text style={styles.anomalyAlertSub}>
                  Mkulima aliyewasilisha zaidi ya kilo 200 za cherry kwa siku anahitaji ukaguzi wa shambani.
                </Text>
              </View>
            </View>
          )}

          {/* KPI Dashboard Cards */}
          <View style={styles.kpiGrid}>
            {/* Total Cherry Intake */}
            <GlassCard style={styles.kpiCard}>
              <Text style={[styles.kpiLabel, { color: colors.textMute }]}>
                {language === 'sw' ? 'Jumla ya Cherry (kg)' : 'Total Cherry Intake'}
              </Text>
              <Text style={[styles.kpiVal, { color: colors.text }]}>
                {summary.totalCherryKg.toLocaleString()} <Text style={{ fontSize: 14 }}>kg</Text>
              </Text>
              <View style={styles.kpiSubRow}>
                <Text style={{ fontSize: 11, color: '#22d15a', fontWeight: '700' }}>
                  {summary.grade1Percentage.toFixed(1)}% Grade 1
                </Text>
                <Text style={{ fontSize: 11, color: colors.textMute }}>
                  • {summary.totalDeliveriesCount} tickets
                </Text>
              </View>
            </GlassCard>

            {/* Estimated Parchment Equivalent */}
            <GlassCard style={styles.kpiCard}>
              <Text style={[styles.kpiLabel, { color: colors.textMute }]}>
                {language === 'sw' ? 'Kadirio la Parchment (kg)' : 'Parchment Yield (5.5:1)'}
              </Text>
              <Text style={[styles.kpiVal, { color: '#22d15a' }]}>
                {summary.estimatedParchmentKg.toLocaleString()} <Text style={{ fontSize: 14 }}>kg</Text>
              </Text>
              <View style={styles.kpiSubRow}>
                <Text style={{ fontSize: 11, color: colors.textMute }}>
                  Export Outturn Factor
                </Text>
              </View>
            </GlassCard>
          </View>

          {/* Advance Liability Total Card */}
          <GlassCard style={styles.liabilityCard}>
            <View style={styles.liabilityHeader}>
              <View>
                <Text style={[styles.liabilityLabel, { color: colors.textMute }]}>
                  {language === 'sw' ? 'Jumla ya Malipo ya Awali (Advance Liability)' : 'Total Advance Payout Batch'}
                </Text>
                <Text style={styles.liabilityAmount}>
                  KES {summary.totalAdvanceLiabilityKes.toLocaleString()}
                </Text>
              </View>
              <View style={styles.verifiedEscrowBadge}>
                <ShieldCheck size={16} color="#22d15a" />
                <Text style={styles.verifiedEscrowText}>RECONCILED</Text>
              </View>
            </View>
            <Text style={[styles.liabilityNote, { color: colors.textMute }]}>
              {language === 'sw'
                ? 'Kiwango cha malipo ya awali kimeidhinishwa kwa mujibu wa taratibu za Ushirika (KES 110/kg Grade 1, KES 55/kg Buni).'
                : 'Advance payout calculated per cooperative schedule (KES 110/kg Grade 1, KES 55/kg Buni).'}
            </Text>
          </GlassCard>

          {/* Delivery Log Section Header */}
          <View style={styles.logHeaderRow}>
            <Text style={[styles.logSectionTitle, { color: colors.text }]}>
              {language === 'sw' ? 'Kumbukumbu za Upimaji (Delivery Log)' : 'Intake Tickets Log'}
            </Text>

            {/* Filter Pills */}
            <View style={styles.filterPillsRow}>
              {(['all', 'grade_1_cherry', 'buni'] as const).map((filterKey) => {
                const isSelected = selectedGradeFilter === filterKey;
                const label =
                  filterKey === 'all'
                    ? 'Yote'
                    : filterKey === 'grade_1_cherry'
                    ? 'Grade 1'
                    : 'Buni';
                return (
                  <TouchableOpacity
                    key={filterKey}
                    style={[
                      styles.filterPill,
                      isSelected && styles.filterPillActive,
                    ]}
                    onPress={() => setSelectedGradeFilter(filterKey)}
                  >
                    <Text
                      style={[
                        styles.filterPillText,
                        { color: isSelected ? '#080A08' : colors.textMute },
                      ]}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Delivery Tickets List */}
          <View style={{ gap: 10 }}>
            {filteredDeliveries.map((item) => (
              <GlassCard key={item.id} style={styles.deliveryTicketCard}>
                <View style={styles.ticketTopRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.ticketFarmerName, { color: colors.text }]}>
                      {item.farmerName}
                    </Text>
                    <Text style={[styles.ticketMemberMeta, { color: colors.textMute }]}>
                      #{item.memberNumber} • Aina: {item.variety}
                    </Text>
                  </View>

                  <View style={styles.ticketWeightPill}>
                    <Text style={styles.ticketWeightText}>
                      {item.netWeightKg} kg
                    </Text>
                  </View>
                </View>

                <View style={styles.ticketDivider} />

                <View style={styles.ticketBottomRow}>
                  <View style={styles.ticketGradeBadge}>
                    <Text style={styles.ticketGradeText}>
                      {item.grade === 'buni' ? 'BUNI' : 'GRADE 1 CHERRY'}
                    </Text>
                  </View>

                  <Text style={styles.ticketAdvanceKes}>
                    KES {item.totalAdvanceKes.toLocaleString()}
                  </Text>
                </View>
              </GlassCard>
            ))}
          </View>

          <View style={{ height: 40 }} />
        </ScrollView>
      </View>
    </PageScaffold>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    maxWidth: 600,
    width: '100%',
    alignSelf: 'center',
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: {
    flex: 1,
  },
  headerSubTitle: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 2,
  },
  clerkIntakeShortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#22d15a',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
  },
  clerkIntakeShortcutText: {
    color: '#080A08',
    fontSize: 12,
    fontWeight: '800',
  },
  roleToggleRow: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 10,
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderRadius: 12,
    padding: 3,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  roleToggleTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleToggleTabActive: {
    backgroundColor: '#2E6F40',
  },
  roleToggleTabActiveExporter: {
    backgroundColor: '#22d15a',
  },
  roleToggleText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  seasonBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  seasonPill: {
    backgroundColor: 'rgba(34,209,90,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  seasonPillText: {
    color: '#22d15a',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  seasonStatusText: {
    fontSize: 11,
    fontWeight: '500',
  },
  anomalyAlertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(255,184,0,0.12)',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,184,0,0.3)',
    marginBottom: 16,
  },
  anomalyAlertTitle: {
    color: '#FFB800',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 2,
  },
  anomalyAlertSub: {
    color: '#AAAAAA',
    fontSize: 11,
    lineHeight: 15,
  },
  kpiGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  kpiCard: {
    flex: 1,
    padding: 14,
    borderRadius: 16,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 4,
  },
  kpiVal: {
    fontSize: 22,
    fontWeight: '700',
    fontFamily: 'InstrumentSerif',
  },
  kpiSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  liabilityCard: {
    padding: 16,
    borderRadius: 18,
    marginBottom: 18,
  },
  liabilityHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  liabilityLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  liabilityAmount: {
    fontSize: 28,
    fontWeight: '700',
    color: '#22d15a',
    fontFamily: 'InstrumentSerif',
  },
  verifiedEscrowBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(34,209,90,0.12)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  verifiedEscrowText: {
    color: '#22d15a',
    fontSize: 10,
    fontWeight: '800',
  },
  liabilityNote: {
    fontSize: 11,
    lineHeight: 15,
  },
  logHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  logSectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  filterPillsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  filterPillActive: {
    backgroundColor: '#22d15a',
  },
  filterPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  deliveryTicketCard: {
    padding: 14,
    borderRadius: 16,
  },
  ticketTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ticketFarmerName: {
    fontSize: 14,
    fontWeight: '700',
  },
  ticketMemberMeta: {
    fontSize: 11,
    marginTop: 2,
  },
  ticketWeightPill: {
    backgroundColor: 'rgba(34,209,90,0.15)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  ticketWeightText: {
    color: '#22d15a',
    fontSize: 14,
    fontWeight: '800',
  },
  ticketDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
    marginVertical: 10,
  },
  ticketBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ticketGradeBadge: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  ticketGradeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#AAAAAA',
  },
  ticketAdvanceKes: {
    fontSize: 15,
    fontWeight: '700',
    color: '#22d15a',
    fontFamily: 'InstrumentSerif',
  },
});
