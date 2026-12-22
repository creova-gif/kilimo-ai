import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, Platform } from 'react-native';
import {
  Plus,
  MapPin,
  Sprout,
  Wheat,
  CloudRain,
  Package,
  Users,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import PageScaffold, { GlassCard, SectionHeader, EmptyState } from '../components/PageScaffold';
import { useTheme, COLORS, withAlpha } from '../constants/Theme';
import { useFarmOpsStore } from '../store/useFarmOpsStore';
import type { CropCycle, Farm, Plot } from '../lib/farm/types';
import { useActiveMarket } from '../store/useEnterpriseStore';
import { formatMoney } from '../lib/markets';

const CROP_OPTIONS = [
  'Maize',
  'Beans',
  'Coffee',
  'Tea',
  'Horticulture',
  'Rice',
  'Sorghum',
  'Other',
];
const statusColor = (status: CropCycle['status'], colors: any) =>
  status === 'growing'
    ? colors.primary
    : status === 'harvested'
      ? COLORS.success
      : status === 'failed'
        ? COLORS.error
        : colors.textMute;

export default function FarmsScreen() {
  const market = useActiveMarket();
  const { colors } = useTheme();
  const {
    farms,
    plots,
    cropCycles,
    harvests,
    inputs,
    observations,
    cycleOutcomes,
    seasonOutcomes,
    hydrated,
    syncError,
    addFarm,
    addPlot,
    addCropCycle,
    addHarvest,
    addInput,
    addObservation,
    addLabor,
    updateCropCycleStatus,
    hydrate,
  } = useFarmOpsStore();

  const [showFarmForm, setShowFarmForm] = useState(false);
  const [farmName, setFarmName] = useState('');
  const [farmRegion, setFarmRegion] = useState('');
  const [plotTarget, setPlotTarget] = useState<string | null>(null);
  const [plotName, setPlotName] = useState('');
  const [plotArea, setPlotArea] = useState('');
  const [cycleTarget, setCycleTarget] = useState<string | null>(null);
  const [cycleCrop, setCycleCrop] = useState('Maize');
  const [cycleSeason, setCycleSeason] = useState('');
  const [harvestTarget, setHarvestTarget] = useState<string | null>(null);
  const [harvestKg, setHarvestKg] = useState('');
  const [harvestDate, setHarvestDate] = useState(new Date().toISOString().slice(0, 10));
  const [inputTarget, setInputTarget] = useState<string | null>(null);
  const [inputProduct, setInputProduct] = useState('');
  const [inputQty, setInputQty] = useState('');
  const [inputCost, setInputCost] = useState('');
  const [obsTarget, setObsTarget] = useState<string | null>(null);
  const [obsKind, setObsKind] = useState<'pest' | 'disease' | 'weed' | 'note'>('pest');
  const [obsNotes, setObsNotes] = useState('');
  const [laborTarget, setLaborTarget] = useState<string | null>(null);
  const [laborTask, setLaborTask] = useState('');
  const [laborHours, setLaborHours] = useState('');

  const stats = useMemo(
    () => ({
      activeCycles: cropCycles.filter((c) => c.status === 'growing').length,
      totalArea: plots.reduce((sum, p) => sum + (p.area_ha ?? 0), 0),
      totalYield: harvests.reduce((sum, h) => sum + h.yield_kg, 0),
    }),
    [cropCycles, plots, harvests]
  );

  const plotsByFarm = useMemo(() => {
    const map = new Map<string, Plot[]>();
    for (const p of plots) {
      const list = map.get(p.farm_id) ?? [];
      list.push(p);
      map.set(p.farm_id, list);
    }
    return map;
  }, [plots]);

  const cyclesByPlot = useMemo(() => {
    const map = new Map<string, CropCycle[]>();
    for (const c of cropCycles) {
      const list = map.get(c.plot_id) ?? [];
      list.push(c);
      map.set(c.plot_id, list);
    }
    return map;
  }, [cropCycles]);

  const farmById = useMemo(() => new Map(farms.map((f) => [f.id, f])), [farms]);
  const plotById = useMemo(() => new Map(plots.map((p) => [p.id, p])), [plots]);

  const submitFarm = () => {
    if (!farmName.trim()) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    addFarm({ name: farmName.trim(), region: farmRegion.trim() || null, country: 'KE' });
    setFarmName('');
    setFarmRegion('');
    setShowFarmForm(false);
  };

  const submitPlot = () => {
    if (!plotTarget || !plotName.trim()) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    addPlot({
      farm_id: plotTarget,
      name: plotName.trim(),
      area_ha: plotArea ? Number(plotArea) : null,
    });
    setPlotName('');
    setPlotArea('');
    setPlotTarget(null);
  };

  const submitCycle = () => {
    if (!cycleTarget) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    addCropCycle({
      plot_id: cycleTarget,
      crop: cycleCrop,
      season_label: cycleSeason.trim() || null,
      planting_date: new Date().toISOString().slice(0, 10),
      status: 'growing',
    });
    setCycleSeason('');
    setCycleTarget(null);
  };

  const submitHarvest = () => {
    const kg = Number(harvestKg);
    if (!harvestTarget || !kg || kg <= 0) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    addHarvest({ crop_cycle_id: harvestTarget, harvested_at: harvestDate, yield_kg: kg });
    setHarvestKg('');
    setHarvestTarget(null);
  };

  const submitInput = () => {
    if (!inputTarget || !inputProduct.trim()) return;
    addInput({
      crop_cycle_id: inputTarget,
      input_type: 'fertilizer',
      product_name: inputProduct.trim(),
      quantity: inputQty ? Number(inputQty) : null,
      unit: 'kg',
      cost: inputCost ? Number(inputCost) : null,
      currency: 'KES',
      applied_at: new Date().toISOString(),
    });
    setInputProduct('');
    setInputQty('');
    setInputCost('');
    setInputTarget(null);
  };

  const submitObservation = () => {
    if (!obsTarget || !obsNotes.trim()) return;
    const cycle = cropCycles.find((c) => c.plot_id === obsTarget);
    addObservation({
      plot_id: obsTarget,
      crop_cycle_id: cycle?.id ?? null,
      observed_at: new Date().toISOString(),
      kind: obsKind,
      notes: obsNotes.trim(),
    });
    setObsNotes('');
    setObsTarget(null);
  };

  const submitLabor = () => {
    if (!laborTarget || !laborTask.trim()) return;
    const farm = farmById.get(laborTarget);
    addLabor({
      farm_id: laborTarget,
      plot_id: farm ? (plotsByFarm.get(laborTarget)?.[0]?.id ?? null) : null,
      task: laborTask.trim(),
      hours: laborHours ? Number(laborHours) : null,
      currency: 'KES',
      worked_on: new Date().toISOString().slice(0, 10),
    });
    setLaborTask('');
    setLaborHours('');
    setLaborTarget(null);
  };

  const input = {
    backgroundColor: colors.background,
    color: colors.text,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'web' ? 8 : 10,
    fontSize: 14,
  } as const;

  const renderCycleCard = (cycle: CropCycle) => {
    const plot = plotById.get(cycle.plot_id);
    const farm = plot ? farmById.get(plot.farm_id) : undefined;
    const cycleInputs = inputs.filter((i) => i.crop_cycle_id === cycle.id);
    const cycleHarvests = harvests.filter((h) => h.crop_cycle_id === cycle.id);
    const cycleObs = observations.filter((o) => o.crop_cycle_id === cycle.id);
    const totalCost = cycleInputs.reduce((s, i) => s + (i.cost ?? 0), 0);
    const totalYield = cycleHarvests.reduce((s, h) => s + h.yield_kg, 0);
    const outcome = cycleOutcomes.find((o) => o.crop_cycle_id === cycle.id);
    const sc = statusColor(cycle.status, colors);

    return (
      <GlassCard key={cycle.id} style={styles.cycleCard}>
        <View style={styles.cycleHeader}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cycleCrop, { color: colors.text }]}>{cycle.crop}</Text>
            <Text style={[styles.cycleMeta, { color: colors.textMute }]}>
              {farm?.name ?? 'Farm'} · {plot?.name ?? 'Plot'}
              {cycle.season_label ? ` · ${cycle.season_label}` : ''}
            </Text>
          </View>
          <View style={[styles.statusPill, { backgroundColor: withAlpha(sc, 0.133) }]}>
            <Text style={[styles.statusText, { color: sc }]}>{cycle.status.toUpperCase()}</Text>
          </View>
        </View>

        <View style={styles.cycleStats}>
          <View style={styles.statItem}>
            <Package size={13} color={colors.textMute} />
            <Text style={[styles.statText, { color: colors.textMute }]}>
              {cycleInputs.length} inputs
              {totalCost > 0 ? ` · ${formatMoney(totalCost, market, { form: 'code' })}` : ''}
            </Text>
          </View>
          <View style={styles.statItem}>
            <AlertCircle size={13} color={colors.textMute} />
            <Text style={[styles.statText, { color: colors.textMute }]}>
              {cycleObs.length} observations
            </Text>
          </View>
          {totalYield > 0 && (
            <View style={styles.statItem}>
              <Wheat size={13} color={colors.primary} />
              <Text style={[styles.statText, { color: colors.primary }]}>
                {totalYield.toLocaleString()} kg
              </Text>
            </View>
          )}
          {outcome && outcome.yield_kg_per_ha != null && (
            <View style={styles.statItem}>
              <TrendingUp size={13} color={colors.primary} />
              <Text style={[styles.statText, { color: colors.text }]}>
                {outcome.yield_kg_per_ha.toLocaleString(undefined, { maximumFractionDigits: 0 })}{' '}
                kg/ha
              </Text>
            </View>
          )}
          {outcome && outcome.input_cost_per_kg != null && (
            <View style={styles.statItem}>
              <Package size={13} color={colors.textMute} />
              <Text style={[styles.statText, { color: colors.textMute }]}>
                KES{' '}
                {outcome.input_cost_per_kg.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                /kg in
              </Text>
            </View>
          )}
          {outcome && outcome.labor_hours > 0 && (
            <View style={styles.statItem}>
              <Users size={13} color={colors.textMute} />
              <Text style={[styles.statText, { color: colors.textMute }]}>
                {outcome.labor_hours.toLocaleString(undefined, { maximumFractionDigits: 1 })}h labor
              </Text>
            </View>
          )}
        </View>

        <View style={styles.cycleActions}>
          {cycle.status !== 'harvested' && cycle.status !== 'failed' && (
            <>
              <TouchableOpacity
                style={[styles.actionBtn, { borderColor: colors.primary }]}
                onPress={() => setInputTarget(inputTarget === cycle.id ? null : cycle.id)}
              >
                <Text style={[styles.actionBtnText, { color: colors.primary }]}>+ Input</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionBtn, { borderColor: colors.primary }]}
                onPress={() => setObsTarget(obsTarget === cycle.id ? null : cycle.id)}
              >
                <Text style={[styles.actionBtnText, { color: colors.primary }]}>+ Observe</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionBtn, { borderColor: colors.primary }]}
                onPress={() => setHarvestTarget(harvestTarget === cycle.id ? null : cycle.id)}
              >
                <Text style={[styles.actionBtnText, { color: colors.primary }]}>Harvest</Text>
              </TouchableOpacity>
            </>
          )}
          {cycle.status === 'growing' && (
            <TouchableOpacity
              style={[styles.actionBtn, { borderColor: colors.textMute }]}
              onPress={() => updateCropCycleStatus(cycle.id, 'failed')}
            >
              <Text style={[styles.actionBtnText, { color: colors.textMute }]}>Mark failed</Text>
            </TouchableOpacity>
          )}
        </View>

        {inputTarget === cycle.id && (
          <View style={styles.inlineForm}>
            <TextInput
              style={input}
              placeholder="Product (e.g. CAN 17:17)"
              value={inputProduct}
              onChangeText={setInputProduct}
            />
            <View style={styles.inlineRow}>
              <TextInput
                style={[input, { flex: 1 }]}
                placeholder="Qty kg"
                value={inputQty}
                onChangeText={setInputQty}
                keyboardType="numeric"
              />
              <TextInput
                style={[input, { flex: 1 }]}
                placeholder="Cost KES"
                value={inputCost}
                onChangeText={setInputCost}
                keyboardType="numeric"
              />
            </View>
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              onPress={submitInput}
            >
              <Text style={styles.primaryBtnText}>Save input</Text>
            </TouchableOpacity>
          </View>
        )}

        {obsTarget === cycle.id && (
          <View style={styles.inlineForm}>
            <View style={styles.chipRow}>
              {(['pest', 'disease', 'weed', 'note'] as const).map((k) => (
                <TouchableOpacity
                  key={k}
                  style={[styles.chip, obsKind === k && { backgroundColor: colors.primary }]}
                  onPress={() => setObsKind(k)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: obsKind === k ? COLORS.cardLight : colors.text },
                    ]}
                  >
                    {k}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={input}
              placeholder="What did you see?"
              value={obsNotes}
              onChangeText={setObsNotes}
              multiline
            />
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              onPress={submitObservation}
            >
              <Text style={styles.primaryBtnText}>Save observation</Text>
            </TouchableOpacity>
          </View>
        )}

        {harvestTarget === cycle.id && (
          <View style={styles.inlineForm}>
            <View style={styles.inlineRow}>
              <TextInput
                style={[input, { flex: 1 }]}
                placeholder="Yield (kg)"
                value={harvestKg}
                onChangeText={setHarvestKg}
                keyboardType="numeric"
              />
              <TextInput
                style={[input, { flex: 1 }]}
                placeholder="Date YYYY-MM-DD"
                value={harvestDate}
                onChangeText={setHarvestDate}
              />
            </View>
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              onPress={submitHarvest}
            >
              <Text style={styles.primaryBtnText}>Record harvest</Text>
            </TouchableOpacity>
          </View>
        )}
      </GlassCard>
    );
  };

  return (
    <PageScaffold
      title="Shamba Zangu"
      subtitle="My farms & seasons"
      badge={hydrated ? (syncError ? 'LOCAL' : 'SYNCED') : '…'}
      headerRight={
        <TouchableOpacity
          onPress={() => {
            void hydrate();
          }}
          accessibilityLabel="Refresh"
        >
          <CloudRain size={20} color={colors.textMute} />
        </TouchableOpacity>
      }
    >
      <View style={styles.statsRow}>
        {[
          { icon: MapPin, label: 'Farms', value: farms.length },
          { icon: Sprout, label: 'Plots', value: plots.length },
          { icon: Wheat, label: 'Growing', value: stats.activeCycles },
          { icon: CheckCircle2, label: 'Yield kg', value: Math.round(stats.totalYield) },
        ].map(({ icon: Icon, label, value }) => (
          <GlassCard key={label} style={styles.statCard}>
            <Icon size={16} color={colors.primary} />
            <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
            <Text style={[styles.statLabel, { color: colors.textMute }]}>{label}</Text>
          </GlassCard>
        ))}
      </View>

      {syncError === 'offline_or_unauthed' && (
        <View style={[styles.syncNote, { borderColor: colors.border }]}>
          <Text style={[styles.syncNoteText, { color: colors.textMute }]}>
            Working offline — records save on this device and sync when you sign in.
          </Text>
        </View>
      )}

      <SectionHeader
        title="Farms"
        action={showFarmForm ? 'Close' : '+ Add'}
        onAction={() => setShowFarmForm(!showFarmForm)}
      />

      {showFarmForm && (
        <GlassCard style={styles.formCard}>
          <TextInput
            style={input}
            placeholder="Farm name (e.g. Kiamaina)"
            value={farmName}
            onChangeText={setFarmName}
          />
          <TextInput
            style={input}
            placeholder="Region (e.g. Nyeri)"
            value={farmRegion}
            onChangeText={setFarmRegion}
          />
          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
            onPress={submitFarm}
          >
            <Text style={styles.primaryBtnText}>Create farm</Text>
          </TouchableOpacity>
        </GlassCard>
      )}

      {farms.length === 0 && !showFarmForm ? (
        <EmptyState
          icon={<Sprout size={40} color={colors.textMute} />}
          title="No farms yet"
          body="Add your first farm to start tracking plots, seasons and harvests."
          cta="Add farm"
          onCta={() => setShowFarmForm(true)}
        />
      ) : (
        farms.map((farm: Farm) => {
          const farmPlots = plotsByFarm.get(farm.id) ?? [];
          const farmSeasons = seasonOutcomes.filter((o) => o.farm_id === farm.id);
          return (
            <GlassCard key={farm.id} style={styles.farmCard}>
              <View style={styles.farmHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.farmName, { color: colors.text }]}>{farm.name}</Text>
                  <Text style={[styles.farmMeta, { color: colors.textMute }]}>
                    {farm.region ?? farm.country}
                    {farmPlots.length > 0
                      ? ` · ${farmPlots.reduce((s, p) => s + (p.area_ha ?? 0), 0).toFixed(1)} ha`
                      : ''}
                  </Text>
                </View>
                <TouchableOpacity
                  style={[styles.actionBtn, { borderColor: colors.primary }]}
                  onPress={() => setLaborTarget(laborTarget === farm.id ? null : farm.id)}
                >
                  <Users size={13} color={colors.primary} />
                  <Text style={[styles.actionBtnText, { color: colors.primary }]}> Labor</Text>
                </TouchableOpacity>
              </View>

              {farmSeasons.length > 0 && (
                <View style={[styles.seasonStrip, { borderColor: colors.border }]}>
                  <Text style={[styles.seasonStripTitle, { color: colors.textMute }]}>
                    Season outcomes
                  </Text>
                  {farmSeasons.map((s) => (
                    <View key={s.season_label} style={styles.seasonRow}>
                      <Text style={[styles.seasonLabel, { color: colors.text }]}>
                        {s.season_label}
                      </Text>
                      <Text style={[styles.seasonMeta, { color: colors.textMute }]}>
                        {s.cycles} cycles{s.crops > 1 ? ` · ${s.crops} crops` : ''}
                        {s.total_yield_kg > 0
                          ? ` · ${Math.round(s.total_yield_kg).toLocaleString()} kg`
                          : ''}
                        {s.yield_kg_per_ha != null
                          ? ` · ${s.yield_kg_per_ha.toLocaleString(undefined, {
                              maximumFractionDigits: 0,
                            })} kg/ha`
                          : ''}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {laborTarget === farm.id && (
                <View style={styles.inlineForm}>
                  <TextInput
                    style={input}
                    placeholder="Task (e.g. Weeding)"
                    value={laborTask}
                    onChangeText={setLaborTask}
                  />
                  <TextInput
                    style={input}
                    placeholder="Hours"
                    value={laborHours}
                    onChangeText={setLaborHours}
                    keyboardType="numeric"
                  />
                  <TouchableOpacity
                    style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                    onPress={submitLabor}
                  >
                    <Text style={styles.primaryBtnText}>Log labor</Text>
                  </TouchableOpacity>
                </View>
              )}

              {farmPlots.map((plot) => {
                const plotCycles = cyclesByPlot.get(plot.id) ?? [];
                return (
                  <View key={plot.id} style={[styles.plotBlock, { borderTopColor: colors.border }]}>
                    <View style={styles.plotHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.plotName, { color: colors.text }]}>{plot.name}</Text>
                        <Text style={[styles.plotMeta, { color: colors.textMute }]}>
                          {plot.area_ha ? `${plot.area_ha} ha` : 'Area not set'}
                          {plot.soil_type ? ` · ${plot.soil_type}` : ''}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={[styles.actionBtn, { borderColor: colors.primary }]}
                        onPress={() => setCycleTarget(cycleTarget === plot.id ? null : plot.id)}
                      >
                        <Plus size={13} color={colors.primary} />
                        <Text style={[styles.actionBtnText, { color: colors.primary }]}>
                          {' '}
                          Cycle
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {cycleTarget === plot.id && (
                      <View style={styles.inlineForm}>
                        <View style={styles.chipRow}>
                          {CROP_OPTIONS.map((c) => (
                            <TouchableOpacity
                              key={c}
                              style={[
                                styles.chip,
                                cycleCrop === c && { backgroundColor: colors.primary },
                              ]}
                              onPress={() => setCycleCrop(c)}
                            >
                              <Text
                                style={[
                                  styles.chipText,
                                  { color: cycleCrop === c ? COLORS.cardLight : colors.text },
                                ]}
                              >
                                {c}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                        <TextInput
                          style={input}
                          placeholder="Season (e.g. 2026 Long Rains)"
                          value={cycleSeason}
                          onChangeText={setCycleSeason}
                        />
                        <TouchableOpacity
                          style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                          onPress={submitCycle}
                        >
                          <Text style={styles.primaryBtnText}>Start season</Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    {plotCycles.map(renderCycleCard)}
                  </View>
                );
              })}

              <TouchableOpacity
                style={[styles.addPlotBtn, { borderColor: colors.border }]}
                onPress={() => setPlotTarget(plotTarget === farm.id ? null : farm.id)}
              >
                <Plus size={14} color={colors.primary} />
                <Text style={[styles.addPlotText, { color: colors.primary }]}>
                  {plotTarget === farm.id ? 'Cancel' : 'Add plot / shamba'}
                </Text>
              </TouchableOpacity>

              {plotTarget === farm.id && (
                <View style={styles.inlineForm}>
                  <TextInput
                    style={input}
                    placeholder="Plot name (e.g. River block)"
                    value={plotName}
                    onChangeText={setPlotName}
                  />
                  <TextInput
                    style={input}
                    placeholder="Area (hectares)"
                    value={plotArea}
                    onChangeText={setPlotArea}
                    keyboardType="numeric"
                  />
                  <TouchableOpacity
                    style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                    onPress={submitPlot}
                  >
                    <Text style={styles.primaryBtnText}>Save plot</Text>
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
  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  statCard: { flex: 1, alignItems: 'center', paddingVertical: 12, gap: 4 },
  statValue: { fontSize: 18, fontWeight: '700' },
  statLabel: { fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
  syncNote: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
    borderStyle: 'dashed',
  },
  syncNoteText: { fontSize: 12, textAlign: 'center' },
  formCard: { padding: 14, gap: 10, marginBottom: 12 },
  farmCard: { padding: 14, marginBottom: 12, gap: 4 },
  farmHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  farmName: { fontSize: 17, fontWeight: '700' },
  farmMeta: { fontSize: 12, marginTop: 2 },
  seasonStrip: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginTop: 4,
    gap: 6,
  },
  seasonStripTitle: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  seasonRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
  },
  seasonLabel: { fontSize: 12, fontWeight: '600', flexShrink: 0 },
  seasonMeta: { fontSize: 11, flexShrink: 1, textAlign: 'right' },
  plotBlock: { borderTopWidth: 1, paddingTop: 10, marginTop: 6, gap: 8 },
  plotHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  plotName: { fontSize: 14, fontWeight: '600' },
  plotMeta: { fontSize: 11, marginTop: 1 },
  cycleCard: { padding: 12, gap: 8, marginTop: 4 },
  cycleHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  cycleCrop: { fontSize: 15, fontWeight: '700' },
  cycleMeta: { fontSize: 11, marginTop: 2 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  statusText: { fontSize: 10, fontWeight: '700', letterSpacing: 0.5 },
  cycleStats: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  statItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statText: { fontSize: 11 },
  cycleActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
  primaryBtn: {
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 2,
  },
  primaryBtnText: { color: COLORS.cardLight, fontWeight: '700', fontSize: 13 },
  addPlotBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingVertical: 10,
    marginTop: 8,
  },
  addPlotText: { fontSize: 13, fontWeight: '600' },
});
