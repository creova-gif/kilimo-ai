/**
 * RillField — Network Profile Selector & Field Simulator Card
 * Interactive developer & field QA tool for benchmarking outbox sync and airtime costs
 * across rural 2G/3G/4G connectivity profiles in East Africa.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Switch, ActivityIndicator } from 'react-native';
import {
  Wifi,
  WifiOff,
  Signal,
  Gauge,
  Clock,
  AlertTriangle,
  CheckCircle2,
  RefreshCw as _RefreshCw,
  Coins,
  HardDrive as _HardDrive,
  Radio,
  Sliders,
  Sparkles,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import { useKilimoStore } from '../../store/useKilimoStore';
import {
  NETWORK_PROFILES,
  NetworkProfileType,
  NetworkProfile,
  FieldNetworkSimulator,
} from '../../lib/network/fieldNetworkSimulator';
import {
  benchmarkOutboxSync,
  OutboxBenchmarkReport,
  SAMPLE_SCALE_TICKET_PAYLOAD,
  SAMPLE_SCAN_RESULT_PAYLOAD,
  SAMPLE_OVERSIZED_BATCH_PAYLOAD,
  MAX_2G_BANDWIDTH_BUDGET_BYTES,
} from '../../lib/network/outboxProfiler';

export interface NetworkProfileSelectorCardProps {
  onProfileChange?: (profile: NetworkProfile) => void;
  defaultProfile?: NetworkProfileType;
}

const PROFILE_OPTIONS: Array<{
  type: NetworkProfileType;
  labelSw: string;
  labelEn: string;
  badge: string;
  icon: (color: string) => React.ReactNode;
}> = [
  {
    type: '2G_EDGE',
    labelSw: '2G EDGE Shambani (50 kbps)',
    labelEn: '2G EDGE Rural (50 kbps)',
    badge: 'Shambani',
    icon: (c) => <Radio size={16} color={c} />,
  },
  {
    type: '3G_RURAL',
    labelSw: '3G Kituo cha Soko (384 kbps)',
    labelEn: '3G Rural Market (384 kbps)',
    badge: 'Sokoni',
    icon: (c) => <Signal size={16} color={c} />,
  },
  {
    type: '4G_URBAN',
    labelSw: '4G Mjini / Bandari (12 Mbps)',
    labelEn: '4G Urban Depot (12 Mbps)',
    badge: 'Mjini',
    icon: (c) => <Wifi size={16} color={c} />,
  },
  {
    type: 'OFFLINE',
    labelSw: 'Hakuna Mtandao (OFFLINE)',
    labelEn: 'Zero Cellular Coverage',
    badge: 'Nje',
    icon: (c) => <WifiOff size={16} color={c} />,
  },
];

export function NetworkProfileSelectorCard({
  onProfileChange,
  defaultProfile = '2G_EDGE',
}: NetworkProfileSelectorCardProps) {
  const { colors, isDark } = useTheme();
  const language = useKilimoStore((s) => s.language);
  const syncQueue = useKilimoStore((s) => s.syncQueue);

  const [activeProfileType, setActiveProfileType] = useState<NetworkProfileType>(defaultProfile);
  const [forcedFailure, setForcedFailure] = useState<boolean>(false);
  const [benchmarking, setBenchmarking] = useState<boolean>(false);
  const [benchmarkResult, setBenchmarkResult] = useState<OutboxBenchmarkReport | null>(null);
  const [testPayloadMode, setTestPayloadMode] = useState<'sample' | 'live' | 'oversized'>('sample');

  const activeProfile = NETWORK_PROFILES[activeProfileType];

  const handleSelectProfile = (type: NetworkProfileType) => {
    setActiveProfileType(type);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (onProfileChange) {
      onProfileChange(NETWORK_PROFILES[type]);
    }
  };

  const handleToggleForcedFailure = (val: boolean) => {
    setForcedFailure(val);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const runBenchmark = async () => {
    setBenchmarking(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);

    try {
      let itemsToTest: any[] = [];

      if (testPayloadMode === 'live' && syncQueue.length > 0) {
        itemsToTest = syncQueue;
      } else if (testPayloadMode === 'oversized') {
        itemsToTest = [SAMPLE_OVERSIZED_BATCH_PAYLOAD];
      } else {
        // Standard sample: 1 scale ticket + 1 disease scan
        itemsToTest = [SAMPLE_SCALE_TICKET_PAYLOAD, SAMPLE_SCAN_RESULT_PAYLOAD];
      }

      const sim = new FieldNetworkSimulator(activeProfileType);
      sim.setForcedFailure(forcedFailure);

      const report = await benchmarkOutboxSync(itemsToTest, activeProfileType, {
        simulator: sim,
        forcedFailure,
      });

      setBenchmarkResult(report);

      if (report.successfulItems > 0) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }
    } catch {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setBenchmarking(false);
    }
  };

  return (
    <View
      testID="network-profile-selector"
      style={[
        styles.card,
        {
          backgroundColor: isDark ? COLORS.cardDark : COLORS.cardLight,
          borderColor: isDark ? COLORS.ink[600] : COLORS.slate[200],
        },
      ]}
    >
      {/* Header */}
      <View style={styles.cardHeader}>
        <View style={styles.headerTitleRow}>
          <View style={[styles.headerIconWrapper, { backgroundColor: `${colors.primary}18` }]}>
            <Sliders size={18} color={colors.primary} />
          </View>
          <View>
            <Text style={[styles.title, { color: colors.text }]}>
              {language === 'sw' ? 'Ulinganishi wa Mtandao' : 'Field Network Simulator'}
            </Text>
            <Text style={[styles.subtitle, { color: colors.textMute }]}>
              {language === 'sw'
                ? 'Pima matumizi ya data na kasi kwenye 2G/3G/4G'
                : 'Benchmark outbox payload size & airtime costs'}
            </Text>
          </View>
        </View>
      </View>

      {/* Profile Selector Buttons */}
      <View style={styles.profileGrid}>
        {PROFILE_OPTIONS.map((opt) => {
          const isSelected = activeProfileType === opt.type;
          return (
            <TouchableOpacity
              key={opt.type}
              testID={`profile-btn-${opt.type}`}
              activeOpacity={0.8}
              onPress={() => handleSelectProfile(opt.type)}
              style={[
                styles.profileButton,
                {
                  backgroundColor: isSelected
                    ? isDark
                      ? COLORS.green[800]
                      : COLORS.green[50]
                    : isDark
                      ? COLORS.ink[700]
                      : COLORS.slate[50],
                  borderColor: isSelected
                    ? colors.primary
                    : isDark
                      ? COLORS.ink[500]
                      : COLORS.slate[200],
                },
              ]}
            >
              <View style={styles.profileBtnHeader}>
                {opt.icon(isSelected ? colors.primary : colors.textMute)}
                <View
                  style={[
                    styles.profileBadge,
                    {
                      backgroundColor: isSelected
                        ? colors.primary
                        : isDark
                          ? COLORS.ink[600]
                          : COLORS.slate[200],
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.profileBadgeText,
                      { color: isSelected ? COLORS.cardLight : colors.textMute },
                    ]}
                  >
                    {opt.badge}
                  </Text>
                </View>
              </View>
              <Text
                style={[
                  styles.profileButtonLabel,
                  { color: isSelected ? colors.primary : colors.text },
                ]}
                numberOfLines={2}
              >
                {language === 'sw' ? opt.labelSw : opt.labelEn}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Live Profile Telemetry Metrics */}
      <View
        style={[
          styles.telemetryBox,
          {
            backgroundColor: isDark ? COLORS.ink[900] : COLORS.slate[100],
            borderColor: isDark ? COLORS.ink[600] : COLORS.slate[200],
          },
        ]}
      >
        <View style={styles.telemetryRow}>
          <View style={styles.telemetryItem}>
            <View style={styles.telemetryLabelRow}>
              <Gauge size={13} color={colors.textMute} />
              <Text style={[styles.telemetryLabel, { color: colors.textMute }]}>
                {language === 'sw' ? 'Kasi ya Mtandao' : 'Bandwidth'}
              </Text>
            </View>
            <Text style={[styles.telemetryValue, { color: colors.text }]}>
              {activeProfile.bandwidthKbps >= 1000
                ? `${activeProfile.bandwidthKbps / 1000} Mbps`
                : `${activeProfile.bandwidthKbps} kbps`}
            </Text>
          </View>

          <View style={styles.telemetryItem}>
            <View style={styles.telemetryLabelRow}>
              <Clock size={13} color={colors.textMute} />
              <Text style={[styles.telemetryLabel, { color: colors.textMute }]}>
                {language === 'sw' ? 'Ucheleweshaji' : 'Base Latency'}
              </Text>
            </View>
            <Text style={[styles.telemetryValue, { color: colors.text }]}>
              {activeProfile.baseLatencyMs} ms
            </Text>
          </View>
        </View>

        <View style={[styles.telemetryRow, { marginTop: 10 }]}>
          <View style={styles.telemetryItem}>
            <View style={styles.telemetryLabelRow}>
              <AlertTriangle size={13} color={COLORS.amber[500]} />
              <Text style={[styles.telemetryLabel, { color: colors.textMute }]}>
                {language === 'sw' ? 'Upotevu wa Pakiti' : 'Packet Loss'}
              </Text>
            </View>
            <Text
              style={[
                styles.telemetryValue,
                { color: activeProfile.packetLossRate > 0.05 ? COLORS.red[500] : colors.text },
              ]}
            >
              {Math.round(activeProfile.packetLossRate * 100)}%
            </Text>
          </View>

          <View style={styles.telemetryItem}>
            <View style={styles.telemetryLabelRow}>
              <Coins size={13} color={COLORS.teal[500]} />
              <Text style={[styles.telemetryLabel, { color: colors.textMute }]}>
                {language === 'sw' ? 'Gharama ya Salio' : 'Airtime Rate'}
              </Text>
            </View>
            <Text style={[styles.telemetryValue, { color: colors.text }]}>
              {activeProfile.costPerMegabyteKes.toFixed(2)} KES/MB
            </Text>
          </View>
        </View>
      </View>

      {/* Forced Packet Loss Switch (Stress Testing) */}
      <View
        style={[
          styles.switchRow,
          {
            borderColor: isDark ? COLORS.ink[600] : COLORS.slate[200],
          },
        ]}
      >
        <View style={styles.switchInfo}>
          <Text style={[styles.switchTitle, { color: colors.text }]}>
            {language === 'sw' ? 'Washa Upotevu wa Lazima (Drop)' : 'Inject Forced Packet Drop'}
          </Text>
          <Text style={[styles.switchSub, { color: colors.textMute }]}>
            {language === 'sw'
              ? 'Hujaribu ustahimilivu wa outbox kwa kukata mawasiliano'
              : 'Force-drop requests to test queue retries and circuit breaker'}
          </Text>
        </View>
        <Switch
          testID="forced-failure-toggle"
          value={forcedFailure}
          onValueChange={handleToggleForcedFailure}
          trackColor={{ false: COLORS.slate[700], true: COLORS.red[500] }}
          thumbColor={COLORS.cardLight}
        />
      </View>

      {/* Test Payload Selector Mode */}
      <View style={styles.payloadModeContainer}>
        <Text style={[styles.payloadModeLabel, { color: colors.textMute }]}>
          {language === 'sw' ? 'Data ya Jaribio:' : 'Test Payload:'}
        </Text>
        <View style={styles.payloadPillRow}>
          <TouchableOpacity
            onPress={() => setTestPayloadMode('sample')}
            style={[
              styles.payloadPill,
              testPayloadMode === 'sample' && {
                backgroundColor: colors.primary,
                borderColor: colors.primary,
              },
            ]}
          >
            <Text
              style={[
                styles.payloadPillText,
                { color: testPayloadMode === 'sample' ? COLORS.cardLight : colors.textMute },
              ]}
            >
              {language === 'sw' ? 'Kawaida (2.2 KB)' : 'Standard (2.2 KB)'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setTestPayloadMode('oversized')}
            style={[
              styles.payloadPill,
              testPayloadMode === 'oversized' && {
                backgroundColor: COLORS.red[500],
                borderColor: COLORS.red[500],
              },
            ]}
          >
            <Text
              style={[
                styles.payloadPillText,
                { color: testPayloadMode === 'oversized' ? COLORS.cardLight : colors.textMute },
              ]}
            >
              {language === 'sw' ? 'Kubwa mno (>30 KB)' : 'Oversized (>30 KB)'}
            </Text>
          </TouchableOpacity>

          {syncQueue.length > 0 && (
            <TouchableOpacity
              onPress={() => setTestPayloadMode('live')}
              style={[
                styles.payloadPill,
                testPayloadMode === 'live' && {
                  backgroundColor: COLORS.violet[500],
                  borderColor: COLORS.violet[500],
                },
              ]}
            >
              <Text
                style={[
                  styles.payloadPillText,
                  { color: testPayloadMode === 'live' ? COLORS.cardLight : colors.textMute },
                ]}
              >
                {language === 'sw'
                  ? `Halisi (${syncQueue.length})`
                  : `Live Queue (${syncQueue.length})`}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Benchmark Action Button */}
      <TouchableOpacity
        testID="benchmark-outbox-btn"
        activeOpacity={0.85}
        onPress={runBenchmark}
        disabled={benchmarking}
        style={[
          styles.benchmarkButton,
          {
            backgroundColor: colors.primary,
            opacity: benchmarking ? 0.7 : 1,
          },
        ]}
      >
        {benchmarking ? (
          <ActivityIndicator color={COLORS.cardLight} size="small" />
        ) : (
          <Sparkles size={18} color={COLORS.cardLight} />
        )}
        <Text style={styles.benchmarkButtonText}>
          {benchmarking
            ? language === 'sw'
              ? 'Inapima Kasi ya Outbox...'
              : 'Benchmarking Outbox...'
            : language === 'sw'
              ? 'Pima Kasi ya Outbox (Benchmark Outbox)'
              : 'Pima Kasi ya Outbox (Benchmark Outbox)'}
        </Text>
      </TouchableOpacity>

      {/* Benchmark Results Display */}
      {benchmarkResult && (
        <View
          testID="benchmark-result-card"
          style={[
            styles.resultCard,
            {
              backgroundColor: isDark ? COLORS.ink[800] : COLORS.bgLight,
              borderColor: isDark ? COLORS.green[800] : COLORS.slate[200],
            },
          ]}
        >
          <View style={styles.resultHeader}>
            <View style={styles.resultHeaderLeft}>
              {benchmarkResult.successfulItems > 0 ? (
                <CheckCircle2 size={18} color={COLORS.teal[500]} />
              ) : (
                <AlertTriangle size={18} color={COLORS.red[500]} />
              )}
              <Text style={[styles.resultTitle, { color: colors.text }]}>
                {language === 'sw' ? 'Matokeo ya Upimaji' : 'Benchmark Telemetry'}
              </Text>
            </View>

            {/* Bandwidth budget badge */}
            <View
              testID="budget-status-badge"
              style={[
                styles.budgetBadge,
                {
                  backgroundColor: benchmarkResult.budgetCheck.withinBudget
                    ? withAlpha(COLORS.teal[500], 0.133)
                    : withAlpha(COLORS.red[500], 0.133),
                  borderColor: benchmarkResult.budgetCheck.withinBudget
                    ? COLORS.teal[500]
                    : COLORS.red[500],
                },
              ]}
            >
              <Text
                style={[
                  styles.budgetBadgeText,
                  {
                    color: benchmarkResult.budgetCheck.withinBudget
                      ? COLORS.teal[500]
                      : COLORS.red[500],
                  },
                ]}
              >
                {benchmarkResult.budgetCheck.withinBudget ? '2G BUDGET OK' : 'BUDGET EXCEEDED'}
              </Text>
            </View>
          </View>

          {/* Metrics Grid */}
          <View style={styles.metricsGrid}>
            <View style={styles.metricCard}>
              <Text style={[styles.metricLabel, { color: colors.textMute }]}>
                {language === 'sw' ? 'Ukubwa wa Data' : 'Payload Size'}
              </Text>
              <Text style={[styles.metricVal, { color: colors.text }]}>
                {(benchmarkResult.totalBytes / 1024).toFixed(1)} KB
              </Text>
              <Text style={[styles.metricSub, { color: colors.textMute }]}>
                {benchmarkResult.budgetCheck.usagePercentage}% of{' '}
                {MAX_2G_BANDWIDTH_BUDGET_BYTES / 1000}KB Budget
              </Text>
            </View>

            <View style={styles.metricCard}>
              <Text style={[styles.metricLabel, { color: colors.textMute }]}>
                {language === 'sw' ? 'Muda wa Kutuma' : 'Duration'}
              </Text>
              <Text style={[styles.metricVal, { color: colors.text }]}>
                {benchmarkResult.totalDurationMs >= 1000
                  ? `${(benchmarkResult.totalDurationMs / 1000).toFixed(2)}s`
                  : `${benchmarkResult.totalDurationMs}ms`}
              </Text>
              <Text style={[styles.metricSub, { color: colors.textMute }]}>
                {benchmarkResult.totalTransferTimeMs}ms wire / {benchmarkResult.totalLatencyMs}ms
                rtt
              </Text>
            </View>

            <View style={styles.metricCard}>
              <Text style={[styles.metricLabel, { color: colors.textMute }]}>
                {language === 'sw' ? 'Hali / Matone' : 'Status / Drops'}
              </Text>
              <Text
                style={[
                  styles.metricVal,
                  {
                    color: benchmarkResult.successfulItems > 0 ? COLORS.teal[500] : COLORS.red[500],
                  },
                ]}
              >
                {benchmarkResult.successfulItems}/{benchmarkResult.totalItems} OK
              </Text>
              <Text style={[styles.metricSub, { color: colors.textMute }]}>
                {benchmarkResult.packetsDropped} drops, {benchmarkResult.retriesRequired} retries
              </Text>
            </View>

            <View style={styles.metricCard}>
              <Text style={[styles.metricLabel, { color: colors.textMute }]}>
                {language === 'sw' ? 'Gharama ya Salio' : 'Airtime Cost'}
              </Text>
              <Text style={[styles.metricVal, { color: COLORS.teal[500] }]}>
                {benchmarkResult.totalAirtimeCostKes > 0
                  ? `${benchmarkResult.totalAirtimeCostKes.toFixed(4)} KES`
                  : '0.00 KES'}
              </Text>
              <Text style={[styles.metricSub, { color: colors.textMute }]}>
                {activeProfile.costPerMegabyteKes} KES/MB
              </Text>
            </View>
          </View>

          {/* Compression suggestions if budget exceeded */}
          {!benchmarkResult.budgetCheck.withinBudget && (
            <View style={styles.suggestionsBox}>
              <View style={styles.suggestionsHeader}>
                <AlertTriangle size={15} color={COLORS.red[500]} />
                <Text style={styles.suggestionsTitle}>
                  {language === 'sw'
                    ? 'Ushauri wa Kupunguza Ukubwa (Compression Tips):'
                    : '2G Bandwidth Optimization Advisory:'}
                </Text>
              </View>
              {benchmarkResult.budgetCheck.compressionSuggestions.map((sug, i) => (
                <Text key={i} style={styles.suggestionBullet}>
                  • {sug}
                </Text>
              ))}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    marginVertical: 12,
  },
  cardHeader: {
    marginBottom: 14,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerIconWrapper: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
  },
  subtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    marginTop: 2,
  },
  profileGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  profileButton: {
    flexBasis: '48%',
    flexGrow: 1,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  profileBtnHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  profileBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  profileBadgeText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 9,
    textTransform: 'uppercase',
  },
  profileButtonLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
  },
  telemetryBox: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 14,
  },
  telemetryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  telemetryItem: {
    flex: 1,
  },
  telemetryLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 2,
  },
  telemetryLabel: {
    fontFamily: 'Inter_500Medium',
    fontSize: 11,
  },
  telemetryValue: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    marginBottom: 14,
  },
  switchInfo: {
    flex: 1,
    paddingRight: 12,
  },
  switchTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  switchSub: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    marginTop: 2,
  },
  payloadModeContainer: {
    marginBottom: 12,
  },
  payloadModeLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  payloadPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  payloadPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.slate[500],
  },
  payloadPillText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
  },
  benchmarkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 14,
    marginBottom: 14,
  },
  benchmarkButtonText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    color: COLORS.cardLight,
  },
  resultCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  resultHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resultTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 13,
  },
  budgetBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  budgetBadgeText: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 9,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricCard: {
    flexBasis: '48%',
    flexGrow: 1,
    padding: 8,
    borderRadius: 10,
    backgroundColor: withAlpha(COLORS.slate[500], 0.08),
  },
  metricLabel: {
    fontFamily: 'Inter_500Medium',
    fontSize: 10,
    textTransform: 'uppercase',
  },
  metricVal: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    marginVertical: 2,
  },
  metricSub: {
    fontFamily: 'Inter_400Regular',
    fontSize: 10,
  },
  suggestionsBox: {
    marginTop: 12,
    padding: 10,
    borderRadius: 10,
    backgroundColor: withAlpha(COLORS.red[500], 0.082),
    borderWidth: 1,
    borderColor: withAlpha(COLORS.red[500], 0.267),
  },
  suggestionsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  suggestionsTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 11,
    color: COLORS.red[500],
  },
  suggestionBullet: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    color: COLORS.red[500],
    marginBottom: 3,
    lineHeight: 15,
  },
});
