import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, Platform } from 'react-native';
import { Plus, Radio, CloudRain, CheckCircle2, AlertCircle, Wifi } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import PageScaffold, { GlassCard, SectionHeader, EmptyState } from '../components/PageScaffold';
import { useTheme, COLORS, withAlpha } from '../constants/Theme';
import { useFarmOpsStore } from '../store/useFarmOpsStore';
import {
  listDevices,
  registerDevice,
  sendTelemetry,
  hydrateTelemetry,
  type IotDevice,
  type TelemetryReading,
} from '../lib/iot/telemetrySync';
import {
  decodeDraginoSoilPayload,
  decodeMilesightSoilPayload,
  normalizeToHex,
} from '../lib/iot/lorawanIngest';

const KINDS: IotDevice['kind'][] = [
  'soil_sensor',
  'weather_station',
  'flow_meter',
  'livestock_tracker',
  'sprayer_controller',
  'other',
];

const kindLabel = (k: IotDevice['kind']) => k.replace(/_/g, ' ');

/** Decode a pasted uplink: JSON metrics object, or LoRaWAN hex/base64. */
function decodeUplink(raw: string): { metrics: Record<string, unknown>; vendor?: string } {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    return { metrics: parsed };
  }
  const hex = normalizeToHex(trimmed);
  try {
    const d = decodeDraginoSoilPayload(hex);
    return {
      vendor: 'dragino',
      metrics: {
        soil_moisture_pct: d.soilMoisturePct,
        soil_temperature_c: d.soilTemperatureC,
        soil_ec_ds_m: d.soilEcDsM,
        battery_voltage_v: d.batteryVoltageV,
      },
    };
  } catch {
    const d = decodeMilesightSoilPayload(hex);
    return {
      vendor: 'milesight',
      metrics: {
        soil_moisture_pct: d.soilMoisturePct,
        soil_temperature_c: d.soilTemperatureC,
        soil_ec_ds_m: d.soilEcDsM,
        battery_voltage_v: d.batteryVoltageV,
      },
    };
  }
}

export default function DevicesScreen() {
  const { colors } = useTheme();
  const { plots, hydrate: hydrateFarmOps } = useFarmOpsStore();

  const [devices, setDevices] = useState<IotDevice[] | null>(null);
  const [readings, setReadings] = useState<TelemetryReading[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<IotDevice['kind']>('soil_sensor');
  const [vendor, setVendor] = useState('');
  const [model, setModel] = useState('');
  const [deviceEui, setDeviceEui] = useState('');
  const [plotId, setPlotId] = useState<string | null>(null);
  const [newKey, setNewKey] = useState<{ name: string; key: string } | null>(null);
  const [uplinkTarget, setUplinkTarget] = useState<string | null>(null);
  const [uplinkPayload, setUplinkPayload] = useState('');
  const [uplinkMsg, setUplinkMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const [devs, tels] = await Promise.all([listDevices(), hydrateTelemetry(undefined, 30)]);
    setDevices(devs);
    setReadings(tels ?? []);
    if (devs === null) setLoadError('Devices unavailable — sign in to manage hardware.');
    else setLoadError(null);
  }, []);

  useEffect(() => {
    void refresh();
    void hydrateFarmOps();
  }, [refresh, hydrateFarmOps]);

  const plotNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of plots) m.set(p.id, p.name);
    return m;
  }, [plots]);

  const readingsByDevice = useMemo(() => {
    const m = new Map<string, TelemetryReading[]>();
    for (const r of readings) {
      const list = m.get(r.device_id) ?? [];
      list.push(r);
      m.set(r.device_id, list);
    }
    return m;
  }, [readings]);

  const submitDevice = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const res = await registerDevice({
      name: name.trim(),
      kind,
      vendor: vendor.trim() || null,
      model: model.trim() || null,
      device_eui: deviceEui.trim() || null,
      plot_id: plotId,
    });
    setBusy(false);
    if (!res.ok || !res.device) {
      setLoadError(`Registration failed: ${res.error ?? 'unknown'}`);
      return;
    }
    setNewKey({ name: res.device.name, key: res.device.ingest_key });
    setName('');
    setVendor('');
    setModel('');
    setDeviceEui('');
    setPlotId(null);
    setShowForm(false);
    void refresh();
  };

  const submitUplink = async (device: IotDevice) => {
    if (!uplinkPayload.trim() || busy) return;
    setBusy(true);
    setUplinkMsg(null);
    try {
      const { metrics, vendor: v } = decodeUplink(uplinkPayload);
      const res = await sendTelemetry({
        ingest_key: device.ingest_key,
        metrics: metrics as Record<string, number | string | boolean | null>,
        vendor: v ?? device.vendor ?? undefined,
        model: device.model ?? undefined,
        raw: uplinkPayload,
      });
      setUplinkMsg(
        res.ok
          ? { ok: true, text: 'Uplink accepted — reading stored.' }
          : { ok: false, text: `Send failed: ${res.error ?? 'unknown'}` }
      );
      if (res.ok) {
        setUplinkPayload('');
        setUplinkTarget(null);
        void refresh();
      }
    } catch (e) {
      setUplinkMsg({
        ok: false,
        text: `Could not decode payload: ${e instanceof Error ? e.message : 'invalid'}`,
      });
    }
    setBusy(false);
  };

  const input = {
    color: colors.text,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'web' ? 8 : 10,
    fontSize: 14,
  } as const;

  return (
    <PageScaffold
      title="IoT Devices"
      subtitle="Real sensors & uplinks"
      badge={devices === null ? '…' : `${devices.length}`}
      headerRight={
        <TouchableOpacity
          onPress={() => {
            void refresh();
          }}
          accessibilityLabel="Refresh"
        >
          <CloudRain size={20} color={colors.textMute} />
        </TouchableOpacity>
      }
    >
      {loadError && (
        <View style={[styles.syncNote, { borderColor: colors.border }]}>
          <Text style={[styles.syncNoteText, { color: colors.textMute }]}>{loadError}</Text>
        </View>
      )}

      {newKey && (
        <GlassCard style={styles.keyCard}>
          <CheckCircle2 size={18} color={COLORS.success} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.keyTitle, { color: colors.text }]}>{newKey.name} registered</Text>
            <Text style={[styles.keyHint, { color: colors.textMute }]}>
              Save this ingest key — it is shown once and authenticates uplinks from this device:
            </Text>
            <Text selectable style={[styles.keyValue, { color: colors.text }]}>
              {newKey.key}
            </Text>
          </View>
          <TouchableOpacity onPress={() => setNewKey(null)}>
            <Text style={[styles.dismissText, { color: colors.textMute }]}>Done</Text>
          </TouchableOpacity>
        </GlassCard>
      )}

      <SectionHeader
        title="Registered devices"
        action={showForm ? 'Close' : '+ Add'}
        onAction={() => setShowForm(!showForm)}
      />

      {showForm && (
        <GlassCard style={styles.formCard}>
          <TextInput
            style={input}
            placeholder="Device name (e.g. Soil probe — shamba A)"
            value={name}
            onChangeText={setName}
          />
          <View style={styles.chipRow}>
            {KINDS.map((k) => (
              <TouchableOpacity
                key={k}
                style={[styles.chip, kind === k && { backgroundColor: colors.primary }]}
                onPress={() => setKind(k)}
              >
                <Text
                  style={[styles.chipText, { color: kind === k ? COLORS.cardLight : colors.text }]}
                >
                  {kindLabel(k)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.inlineRow}>
            <TextInput
              style={[input, { flex: 1 }]}
              placeholder="Vendor (e.g. Dragino)"
              value={vendor}
              onChangeText={setVendor}
            />
            <TextInput
              style={[input, { flex: 1 }]}
              placeholder="Model"
              value={model}
              onChangeText={setModel}
            />
          </View>
          <TextInput
            style={input}
            placeholder="Device EUI / serial (optional)"
            value={deviceEui}
            onChangeText={setDeviceEui}
            autoCapitalize="none"
          />
          {plots.length > 0 && (
            <View style={styles.chipRow}>
              {plots.slice(0, 8).map((p) => (
                <TouchableOpacity
                  key={p.id}
                  style={[styles.chip, plotId === p.id && { backgroundColor: colors.primary }]}
                  onPress={() => setPlotId(plotId === p.id ? null : p.id)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: plotId === p.id ? COLORS.cardLight : colors.text },
                    ]}
                  >
                    {p.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
          <TouchableOpacity
            style={[
              styles.primaryBtn,
              { backgroundColor: colors.primary, opacity: name.trim() ? 1 : 0.5 },
            ]}
            onPress={() => {
              void submitDevice();
            }}
            disabled={!name.trim()}
          >
            <Text style={styles.primaryBtnText}>Register device</Text>
          </TouchableOpacity>
        </GlassCard>
      )}

      {devices !== null && devices.length === 0 && !showForm ? (
        <EmptyState
          icon={<Radio size={40} color={colors.textMute} />}
          title="No devices yet"
          body="Register a sensor to start receiving real telemetry. Works with any vendor — LoRaWAN, SDI-12, or manual JSON uplinks."
          cta="Add device"
          onCta={() => setShowForm(true)}
        />
      ) : (
        (devices ?? []).map((device) => {
          const deviceReadings = readingsByDevice.get(device.id) ?? [];
          const latest = deviceReadings[0];
          return (
            <GlassCard key={device.id} style={styles.deviceCard}>
              <View style={styles.deviceHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.deviceName, { color: colors.text }]}>{device.name}</Text>
                  <Text style={[styles.deviceMeta, { color: colors.textMute }]}>
                    {kindLabel(device.kind)}
                    {device.vendor ? ` · ${device.vendor}` : ''}
                    {device.model ? ` ${device.model}` : ''}
                    {plotId !== null && plotNameById.get(device.plot_id ?? '')
                      ? ` · ${plotNameById.get(device.plot_id ?? '')}`
                      : ''}
                    {device.device_eui ? ` · ${device.device_eui}` : ''}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor:
                        device.status === 'active'
                          ? COLORS.success
                          : withAlpha(colors.textMute, 0.133),
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      { color: device.status === 'active' ? COLORS.success : colors.textMute },
                    ]}
                  >
                    {device.status.toUpperCase()}
                  </Text>
                </View>
              </View>

              <View style={styles.deviceStats}>
                <View style={styles.statItem}>
                  <Wifi size={13} color={colors.textMute} />
                  <Text style={[styles.statText, { color: colors.textMute }]}>
                    {device.last_seen_at
                      ? `Last seen ${new Date(device.last_seen_at).toLocaleDateString()}`
                      : 'No uplinks yet'}
                  </Text>
                </View>
                <View style={styles.statItem}>
                  <Radio size={13} color={colors.textMute} />
                  <Text style={[styles.statText, { color: colors.textMute }]}>
                    {deviceReadings.length} readings
                  </Text>
                </View>
              </View>

              {latest && (
                <View style={[styles.latestBox, { borderColor: colors.border }]}>
                  <Text style={[styles.latestTitle, { color: colors.textMute }]}>
                    Latest uplink
                  </Text>
                  <Text style={[styles.latestMetrics, { color: colors.text }]} numberOfLines={2}>
                    {Object.entries(latest.metrics)
                      .filter(([, v]) => v !== null && v !== undefined)
                      .map(([k, v]) => `${k}: ${String(v)}`)
                      .join(' · ')}
                  </Text>
                  <Text style={[styles.latestTime, { color: colors.textMute }]}>
                    {new Date(latest.recorded_at).toLocaleString()}
                  </Text>
                </View>
              )}

              <View style={styles.deviceActions}>
                <TouchableOpacity
                  style={[styles.actionBtn, { borderColor: colors.primary }]}
                  onPress={() => {
                    setUplinkTarget(uplinkTarget === device.id ? null : device.id);
                    setUplinkMsg(null);
                  }}
                >
                  <Plus size={13} color={colors.primary} />
                  <Text style={[styles.actionBtnText, { color: colors.primary }]}>
                    {' '}
                    Send uplink
                  </Text>
                </TouchableOpacity>
              </View>

              {uplinkTarget === device.id && (
                <View style={styles.inlineForm}>
                  <TextInput
                    style={[input, styles.uplinkInput]}
                    placeholder='LoRaWAN hex/base64 payload, or JSON metrics e.g. {"soil_moisture_pct": 32.5}'
                    value={uplinkPayload}
                    onChangeText={setUplinkPayload}
                    multiline
                    autoCapitalize="none"
                  />
                  {uplinkMsg && (
                    <View style={styles.statItem}>
                      {uplinkMsg.ok ? (
                        <CheckCircle2 size={13} color={COLORS.success} />
                      ) : (
                        <AlertCircle size={13} color={COLORS.error} />
                      )}
                      <Text
                        style={[
                          styles.statText,
                          { color: uplinkMsg.ok ? COLORS.success : COLORS.error },
                        ]}
                      >
                        {uplinkMsg.text}
                      </Text>
                    </View>
                  )}
                  <TouchableOpacity
                    style={[
                      styles.primaryBtn,
                      { backgroundColor: colors.primary, opacity: uplinkPayload.trim() ? 1 : 0.5 },
                    ]}
                    onPress={() => {
                      void submitUplink(device);
                    }}
                    disabled={!uplinkPayload.trim()}
                  >
                    <Text style={styles.primaryBtnText}>Transmit</Text>
                  </TouchableOpacity>
                </View>
              )}
            </GlassCard>
          );
        })
      )}
    </PageScaffold>
  );
}

const styles = StyleSheet.create({
  syncNote: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
    borderStyle: 'dashed',
  },
  syncNoteText: { fontSize: 12, textAlign: 'center' },
  keyCard: {
    padding: 14,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  keyTitle: { fontSize: 14, fontWeight: '700' },
  keyHint: { fontSize: 11, marginTop: 2 },
  keyValue: {
    fontSize: 12,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    marginTop: 6,
  },
  dismissText: { fontSize: 12, fontWeight: '600' },
  formCard: { padding: 14, gap: 10, marginBottom: 12 },
  deviceCard: { padding: 14, marginBottom: 12, gap: 8 },
  deviceHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  deviceName: { fontSize: 16, fontWeight: '700' },
  deviceMeta: { fontSize: 11, marginTop: 2 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  statusText: { fontSize: 10, fontWeight: '700', letterSpacing: 0.5 },
  deviceStats: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  statItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statText: { fontSize: 11 },
  latestBox: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 4 },
  latestTitle: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  latestMetrics: { fontSize: 12, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  latestTime: { fontSize: 10 },
  deviceActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  actionBtnText: { fontSize: 12, fontWeight: '600' },
  inlineForm: { gap: 8, marginTop: 4 },
  inlineRow: { flexDirection: 'row', gap: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  chipText: { fontSize: 11, fontWeight: '600' },
  uplinkInput: { minHeight: 70, textAlignVertical: 'top' },
  primaryBtn: { borderRadius: 10, paddingVertical: 10, alignItems: 'center', marginTop: 2 },
  primaryBtnText: { color: COLORS.cardLight, fontWeight: '700', fontSize: 13 },
});
