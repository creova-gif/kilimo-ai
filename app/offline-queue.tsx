/**
 * Nje ya Mtandao — Offline Queue Manager
 * Shows pending operations awaiting sync and local storage stats
 */
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import {
  ChevronLeft,
  Wifi,
  WifiOff,
  RefreshCw,
  Camera,
  MessageSquare,
  ShoppingCart,
  ClipboardList,
  CheckCircle2,
  Clock,
  Trash2,
  CloudOff,
  Cloud,
  Zap,
  HardDrive,
  AlertTriangle,
  Info,
} from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  FadeInDown,
  FadeInUp,
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  withSequence as _withSequence,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme, COLORS, withAlpha } from '../constants/Theme';
import { useKilimoStore } from '../store/useKilimoStore';
import { processSyncQueue } from '../lib/offline';
import { NetworkProfileSelectorCard } from '../components/network/NetworkProfileSelectorCard';
import {
  OnDeviceModelOrchestrator,
  ModelPackageDescriptor,
  DeviceHardwareProfile,
} from '../lib/ai/onDeviceModelOrchestrator';

// Removed INITIAL_QUEUE mock

const TYPE_META: Record<
  string,
  { icon: (c: string) => React.ReactNode; color: string; label: string }
> = {
  scan_result: {
    icon: (c) => <Camera size={16} color={c} />,
    color: COLORS.violet[500],
    label: 'SKANI',
  },
  voice_note: {
    icon: (c) => <MessageSquare size={16} color={c} />,
    color: COLORS.info,
    label: 'SAUTI',
  },
  market_order: {
    icon: (c) => <ShoppingCart size={16} color={c} />,
    color: COLORS.amber[500],
    label: 'AGIZO',
  },
  task_complete: {
    icon: (c) => <ClipboardList size={16} color={c} />,
    color: COLORS.brandPrimary,
    label: 'KAZI',
  },
  irrigation_log: {
    icon: (c) => <Zap size={16} color={c} />,
    color: COLORS.cyan[500],
    label: 'MAJI',
  },
};

function fmtAge(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60000) return 'Sasa hivi';
  if (diff < 3600000) return `min ${Math.floor(diff / 60000)} zilizopita`;
  return `saa ${Math.floor(diff / 3600000)} zilizopita`;
}

function SyncSpinner({ syncing }: { syncing: boolean }) {
  const rot = useSharedValue(0);
  useEffect(() => {
    if (syncing) {
      rot.value = withRepeat(withTiming(360, { duration: 800 }), -1, false);
    } else {
      rot.value = withTiming(0, { duration: 200 });
    }
  }, [syncing]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${rot.value}deg` }] }));
  return (
    <Animated.View style={style}>
      <RefreshCw size={18} color={COLORS.cardLight} />
    </Animated.View>
  );
}

export default function OfflineQueueScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const language = useKilimoStore((s) => s.language);
  const online = useKilimoStore((s) => s.isOnline);
  const queue = useKilimoStore((s) => s.syncQueue);
  const dequeueAction = useKilimoStore((s) => s.dequeueAction);
  const [syncing, setSyncing] = useState(false);
  const [synced, setSynced] = useState<string[]>([]);

  // On-Device AI Model Orchestrator & RAM Governor
  const orchestrator = React.useMemo(() => new OnDeviceModelOrchestrator(), []);
  const apkFootprint = React.useMemo(
    () => orchestrator.getInitialApkDownloadFootprint(),
    [orchestrator]
  );
  const [lowRamDeviceMode, setLowRamDeviceMode] = useState(true);
  const [availablePacks, setAvailablePacks] = useState<ModelPackageDescriptor[]>(() =>
    orchestrator.getAvailablePacks()
  );
  const [downloadingPackId, setDownloadingPackId] = useState<string | null>(null);

  const hwProfile: DeviceHardwareProfile = React.useMemo(
    () =>
      lowRamDeviceMode
        ? {
            deviceBrand: 'Tecno',
            modelName: 'Spark Go 2024',
            totalRamMb: 2048,
            freeStorageMb: 640,
            hasNpuDelegate: false,
            osVersion: 'Android 13 (Go Edition)',
            networkConnectivity: online ? '4G_LTE' : 'OFFLINE',
          }
        : {
            deviceBrand: 'Samsung',
            modelName: 'Galaxy A24',
            totalRamMb: 4096,
            freeStorageMb: 2400,
            hasNpuDelegate: true,
            osVersion: 'Android 14',
            networkConnectivity: online ? 'WIFI' : 'OFFLINE',
          },
    [lowRamDeviceMode, online]
  );

  const executionProfile = React.useMemo(
    () => orchestrator.evaluateDeviceExecutionProfile(hwProfile),
    [orchestrator, hwProfile]
  );

  const handleDownloadPack = async (modelId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setDownloadingPackId(modelId);
    try {
      const res = await orchestrator.downloadOnDemandPack(modelId);
      setAvailablePacks([...orchestrator.getAvailablePacks()]);
      setDownloadingPackId(null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        language === 'sw' ? 'Kifurushi Kimepakuliwa' : 'Model Pack Downloaded',
        language === 'sw'
          ? `${res.model.modelName} (${res.model.fileSizeMb} MB) imehifadhiwa kwenye simu na kuhakikiwa kwa SHA-256.`
          : `${res.model.modelName} (${res.model.fileSizeMb} MB) saved locally and verified via SHA-256.`
      );
    } catch (err: any) {
      setDownloadingPackId(null);
      Alert.alert('Error', err?.message || 'Download failed');
    }
  };

  // Estimate 1KB per payload
  const totalKB = queue.length * 1.5;

  const handleSync = async () => {
    if (!online) {
      Alert.alert(
        language === 'sw' ? 'Hakuna Mtandao' : 'No Connection',
        language === 'sw' ? 'Unganisha mtandao kwanza.' : 'Please connect to the internet first.'
      );
      return;
    }
    setSyncing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    // Calls the same real sync processor the app runs automatically when
    // connectivity returns (lib/offline.ts). Previously this button ran its
    // own separate fake timer loop that never called dequeueAction or wrote
    // anything to a backend — every item showed a success checkmark while
    // silently remaining un-synced (and reappearing as "pending" on next
    // visit, since the checkmark state was only ever local component state).
    const beforeIds = new Set(queue.map((q) => q.id));
    await processSyncQueue();
    const afterIds = new Set(useKilimoStore.getState().syncQueue.map((q) => q.id));
    const nowSynced = [...beforeIds].filter((id) => !afterIds.has(id));
    if (nowSynced.length > 0) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSynced((prev) => [...prev, ...nowSynced]);
    }
    if (nowSynced.length < beforeIds.size) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    }
    setSyncing(false);
  };

  const handleDelete = (id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    dequeueAction(id);
  };

  const toggleOnline = () => {
    Haptics.selectionAsync();
    useKilimoStore.getState().setOnlineStatus(!online);
    if (synced.length > 0) setSynced([]);
  };

  return (
    <View style={[s.root, { backgroundColor: colors.background }]}>
      <LinearGradient
        colors={
          isDark
            ? [COLORS.bgDark, COLORS.ink[900], colors.background]
            : [COLORS.sky[50], COLORS.slate[50], colors.background]
        }
        style={StyleSheet.absoluteFill}
        locations={[0, 0.25, 1]}
      />
      <SafeAreaView style={{ flex: 1 }}>
        {/* Header */}
        <View style={s.header}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            style={[s.backBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <ChevronLeft size={20} color={colors.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={[s.title, { color: colors.text }]}>
              {language === 'sw' ? 'Nje ya Mtandao' : 'Offline Queue'}
            </Text>
            <Text style={[s.sub, { color: colors.textMute }]}>
              {queue.length} {language === 'sw' ? 'zinasubiri' : 'pending'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={toggleOnline}
            style={[
              s.onlineBtn,
              {
                backgroundColor: online
                  ? withAlpha(COLORS.brandPrimary, 0.133)
                  : withAlpha(COLORS.red[500], 0.133),
                borderColor: online
                  ? withAlpha(COLORS.brandPrimary, 0.333)
                  : withAlpha(COLORS.red[500], 0.333),
              },
            ]}
          >
            {online ? (
              <Wifi size={16} color={colors.primary} />
            ) : (
              <WifiOff size={16} color={COLORS.red[500]} />
            )}
            <Text style={[s.onlineTxt, { color: online ? colors.primary : COLORS.red[500] }]}>
              {online
                ? language === 'sw'
                  ? 'MTANDAO'
                  : 'ONLINE'
                : language === 'sw'
                  ? 'BILA MTANDAO'
                  : 'OFFLINE'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Status Card */}
        <Animated.View
          entering={FadeInUp.springify()}
          style={{ paddingHorizontal: 16, marginBottom: 8 }}
        >
          <LinearGradient
            colors={
              online
                ? [withAlpha(COLORS.brandPrimary, 0.094), withAlpha(COLORS.brandPrimary, 0.031)]
                : [withAlpha(COLORS.red[500], 0.1), withAlpha(COLORS.red[500], 0.04)]
            }
            style={[
              s.statusCard,
              {
                borderColor: online
                  ? withAlpha(COLORS.brandPrimary, 0.188)
                  : withAlpha(COLORS.red[500], 0.25),
              },
            ]}
          >
            <View
              style={[
                s.statusIcon,
                {
                  backgroundColor: online
                    ? withAlpha(COLORS.brandPrimary, 0.133)
                    : withAlpha(COLORS.red[500], 0.133),
                },
              ]}
            >
              {online ? (
                <Cloud size={22} color={colors.primary} />
              ) : (
                <CloudOff size={22} color={COLORS.red[500]} />
              )}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[s.statusTitle, { color: colors.text }]}>
                {online
                  ? language === 'sw'
                    ? 'Umeunganishwa — tayari kusawazisha'
                    : 'Connected — ready to sync'
                  : language === 'sw'
                    ? 'Huna mtandao — mabadiliko yamehifadhiwa'
                    : 'No connection — changes saved locally'}
              </Text>
              <Text style={[s.statusMeta, { color: colors.textMute }]}>
                {(totalKB / 1024).toFixed(1)} MB{' '}
                {language === 'sw' ? 'inangojea kupakia' : 'waiting to upload'}
                {'  ·  '}
                {language === 'sw' ? 'Hifadhi' : 'Storage'}: 87%{' '}
                {language === 'sw' ? 'bado' : 'free'}
              </Text>
            </View>
            <View style={[s.storageBar, { backgroundColor: colors.border }]}>
              <View
                style={[
                  s.storageFill,
                  { width: '13%', backgroundColor: online ? colors.primary : COLORS.red[500] },
                ]}
              />
            </View>
          </LinearGradient>
        </Animated.View>

        {/* Queue list */}
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
        >
          {queue.length === 0 && (
            <Animated.View entering={FadeInUp} style={[s.empty, { borderColor: colors.border }]}>
              <CheckCircle2 size={32} color={colors.primary} />
              <Text style={[s.emptyTitle, { color: colors.text }]}>
                {language === 'sw' ? 'Hakuna kinachongojea!' : 'Queue is clear!'}
              </Text>
              <Text style={[s.emptySub, { color: colors.textMute }]}>
                {language === 'sw'
                  ? 'Data yote imesawazishwa kikamilifu.'
                  : 'All data has been synced successfully.'}
              </Text>
            </Animated.View>
          )}
          {queue.map((item, i) => {
            const meta = TYPE_META[item.type] || {
              icon: (c: string) => <Info size={16} color={c} />,
              color: COLORS.slate[500],
              label: 'TUKIO',
            };
            const done = synced.includes(item.id);
            return (
              <Animated.View key={item.id} entering={FadeInDown.delay(i * 60).springify()}>
                <View
                  style={[
                    s.qCard,
                    {
                      backgroundColor: colors.card,
                      borderColor: done ? withAlpha(COLORS.brandPrimary, 0.267) : colors.border,
                      opacity: done ? 0.6 : 1,
                    },
                  ]}
                >
                  <View style={[s.typeIcon, { backgroundColor: withAlpha(meta.color, 0.094) }]}>
                    {done ? (
                      <CheckCircle2 size={16} color={colors.primary} />
                    ) : (
                      meta.icon(meta.color)
                    )}
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={[s.qLabel, { color: colors.text }]} numberOfLines={1}>
                        {(item.payload as any)?.label || item.type}
                      </Text>
                      <View
                        style={[s.typeBadge, { backgroundColor: withAlpha(meta.color, 0.094) }]}
                      >
                        <Text style={[s.typeBadgeText, { color: meta.color }]}>{meta.label}</Text>
                      </View>
                    </View>
                    <Text style={[s.qSub, { color: colors.textMute }]} numberOfLines={1}>
                      {(item.payload as any)?.sub || 'Tukio la nje ya mtandao'}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Clock size={10} color={colors.textMute} />
                      <Text style={[s.qMeta, { color: colors.textMute }]}>
                        {fmtAge(new Date(item.createdAt).getTime())}
                      </Text>
                      <Text style={[s.qMeta, { color: colors.textMute }]}>·</Text>
                      <HardDrive size={10} color={colors.textMute} />
                      <Text style={[s.qMeta, { color: colors.textMute }]}>1.5 KB</Text>
                      {item.retries > 0 && (
                        <>
                          <Text style={[s.qMeta, { color: colors.textMute }]}>·</Text>
                          <AlertTriangle size={10} color={COLORS.amber[500]} />
                          <Text style={[s.qMeta, { color: COLORS.amber[500] }]}>
                            {item.retries}x {language === 'sw' ? 'jaribio' : 'retried'}
                          </Text>
                        </>
                      )}
                    </View>
                  </View>
                  {!done && (
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel="Delete queued item"
                      onPress={() => handleDelete(item.id)}
                      style={[s.deleteBtn, { backgroundColor: withAlpha(COLORS.red[500], 0.094) }]}
                    >
                      <Trash2 size={14} color={COLORS.red[500]} />
                    </TouchableOpacity>
                  )}
                  {done && <CheckCircle2 size={18} color={colors.primary} />}
                </View>
              </Animated.View>
            );
          })}
          {/* On-Device AI Footprint & Model Pack Manager (Pillar 3) */}
          <View style={{ marginTop: 20, gap: 10 }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 2,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <HardDrive size={14} color={colors.primary} />
                <Text
                  style={{
                    fontFamily: 'Inter_700Bold',
                    fontSize: 12,
                    color: colors.primary,
                    textTransform: 'uppercase',
                    letterSpacing: 0.8,
                  }}
                >
                  {language === 'sw'
                    ? 'Vifurushi vya AI vya Simu (Offline INT8)'
                    : 'On-Device AI Models & APK Budget'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  Haptics.selectionAsync();
                  setLowRamDeviceMode(!lowRamDeviceMode);
                }}
                style={{
                  backgroundColor: withAlpha(colors.primary, 0.094),
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderRadius: 6,
                }}
              >
                <Text style={{ fontFamily: 'Inter_700Bold', fontSize: 10, color: colors.primary }}>
                  {hwProfile.deviceBrand} ({hwProfile.totalRamMb / 1024}GB RAM)
                </Text>
              </TouchableOpacity>
            </View>

            <View
              style={[
                s.qCard,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  flexDirection: 'column',
                  alignItems: 'stretch',
                  gap: 10,
                },
              ]}
            >
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <View>
                  <Text style={{ fontFamily: 'Inter_700Bold', fontSize: 13, color: colors.text }}>
                    {language === 'sw' ? 'Ukubwa wa APK ya Msingi' : 'Initial APK Download Budget'}
                  </Text>
                  <Text
                    style={{ fontFamily: 'Inter_500Medium', fontSize: 11, color: colors.textMute }}
                  >
                    Core {apkFootprint.coreRuntimeMb} MB + Vision INT8{' '}
                    {apkFootprint.bundledModelsMb} MB
                  </Text>
                </View>
                <View
                  style={{
                    backgroundColor: withAlpha(COLORS.brandPrimary, 0.125),
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 8,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: 'Inter_800ExtraBold',
                      fontSize: 12,
                      color: COLORS.brandPrimary,
                    }}
                  >
                    {apkFootprint.totalInitialDownloadMb} MB / 75 MB
                  </Text>
                </View>
              </View>

              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  paddingTop: 8,
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: colors.border,
                }}
              >
                <Text
                  style={{ fontFamily: 'Inter_600SemiBold', fontSize: 11, color: colors.textMute }}
                >
                  {language === 'sw'
                    ? 'Mfumo wa Kumbukumbu (RAM Governor):'
                    : 'RAM Execution Governor:'}
                </Text>
                <Text style={{ fontFamily: 'Inter_700Bold', fontSize: 11, color: colors.primary }}>
                  {executionProfile.executionMode} (Batch: {executionProfile.maxInferenceBatchSize})
                </Text>
              </View>

              {availablePacks.map((pack) => (
                <View
                  key={pack.modelId}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingTop: 10,
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: colors.border,
                  }}
                >
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={{ fontFamily: 'Inter_700Bold', fontSize: 12, color: colors.text }}>
                      {pack.modelName}
                    </Text>
                    <Text
                      style={{
                        fontFamily: 'Inter_500Medium',
                        fontSize: 11,
                        color: colors.textMute,
                      }}
                    >
                      {pack.quantization} · {pack.fileSizeMb} MB · SHA-256:{' '}
                      {pack.sha256Checksum.slice(0, 10)}...
                    </Text>
                  </View>
                  {pack.isDownloadedLocally ? (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        backgroundColor: withAlpha(COLORS.brandPrimary, 0.094),
                        paddingHorizontal: 8,
                        paddingVertical: 5,
                        borderRadius: 8,
                      }}
                    >
                      <CheckCircle2 size={13} color={COLORS.brandPrimary} />
                      <Text
                        style={{
                          fontFamily: 'Inter_700Bold',
                          fontSize: 10,
                          color: COLORS.brandPrimary,
                        }}
                      >
                        {language === 'sw' ? 'TAYARI' : 'INSTALLED'}
                      </Text>
                    </View>
                  ) : (
                    <TouchableOpacity
                      onPress={() => handleDownloadPack(pack.modelId)}
                      disabled={downloadingPackId === pack.modelId}
                      style={{
                        backgroundColor: colors.primary,
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 8,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: 'Inter_700Bold',
                          fontSize: 11,
                          color: COLORS.cardLight,
                        }}
                      >
                        {downloadingPackId === pack.modelId
                          ? '...'
                          : language === 'sw'
                            ? 'Pakua'
                            : 'Download'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))}
            </View>
          </View>

          {/* Developer / Field Network Tools */}
          <View style={{ marginTop: 24, marginBottom: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <Zap size={14} color={colors.primary} />
              <Text
                style={{
                  fontFamily: 'Inter_700Bold',
                  fontSize: 12,
                  color: colors.primary,
                  textTransform: 'uppercase',
                  letterSpacing: 0.8,
                }}
              >
                {language === 'sw' ? 'Zana za Mtandao Shambani' : 'Developer / Field Network Tools'}
              </Text>
            </View>
            <NetworkProfileSelectorCard />
          </View>
        </ScrollView>

        {/* Sync Button */}
        <View
          style={[s.footer, { backgroundColor: colors.background, borderTopColor: colors.border }]}
        >
          <TouchableOpacity
            onPress={handleSync}
            activeOpacity={0.85}
            style={[
              s.syncBtn,
              {
                backgroundColor: online ? colors.primary : colors.card,
                borderColor: online ? colors.primary : colors.border,
              },
            ]}
          >
            <SyncSpinner syncing={syncing} />
            <Text style={[s.syncText, { color: online ? COLORS.cardLight : colors.textMute }]}>
              {syncing
                ? language === 'sw'
                  ? 'Inasawazisha...'
                  : 'Syncing...'
                : language === 'sw'
                  ? 'Sawazisha Sasa'
                  : 'Sync Now'}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontFamily: 'Inter_700Bold', fontSize: 18 },
  sub: { fontFamily: 'Inter_500Medium', fontSize: 12 },
  onlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  onlineTxt: { fontFamily: 'Inter_800ExtraBold', fontSize: 9, letterSpacing: 0.6 },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  statusIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusTitle: { fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  statusMeta: { fontFamily: 'Inter_500Medium', fontSize: 11 },
  storageBar: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 3, borderRadius: 3 },
  storageFill: { height: 3, borderRadius: 3 },
  qCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
  },
  typeIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qLabel: { fontFamily: 'Inter_700Bold', fontSize: 13 },
  typeBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  typeBadgeText: { fontFamily: 'Inter_800ExtraBold', fontSize: 9 },
  qSub: { fontFamily: 'Inter_500Medium', fontSize: 11 },
  qMeta: { fontFamily: 'Inter_500Medium', fontSize: 10 },
  deleteBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    alignItems: 'center',
    gap: 10,
    padding: 40,
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 40,
  },
  emptyTitle: { fontFamily: 'Inter_700Bold', fontSize: 16 },
  emptySub: { fontFamily: 'Inter_500Medium', fontSize: 13, textAlign: 'center' },
  footer: { padding: 16, borderTopWidth: StyleSheet.hairlineWidth },
  syncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 52,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  syncText: { fontFamily: 'Inter_700Bold', fontSize: 15 },
});
