/**
 * RillField — Enterprise Operations (Inventory / Procurement /
 * Production / Labor). Org-scoped via lib/enterprise/erpOps.ts;
 * data hydrates from Supabase and writes go straight through — no
 * local fabrication. Offline shows an honest empty state.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
  KeyboardAvoidingView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  Package,
  ShoppingCart,
  Factory,
  Users,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Clock,
} from 'lucide-react-native';
import { useTheme, COLORS, withAlpha } from '../../constants/Theme';
import { useActiveMarket, useEnterpriseStore } from '../../store/useEnterpriseStore';
import {
  hydrateErpOps,
  addInventoryItem,
  recordMovement,
  createPurchaseOrder,
  updatePurchaseOrderStatus,
  createProductionBatch,
  updateProductionBatchStatus,
  addLaborShift,
  type ErpOpsBundle,
  type InventoryItem,
  type PurchaseOrder,
  type ProductionBatch,
} from '../../lib/enterprise/erpOps';
import { formatMoney } from '../../lib/markets';

type OpsTab = 'inventory' | 'procurement' | 'production' | 'labor';

const input = (colors: any) => ({
  backgroundColor: colors.card,
  color: colors.text,
  borderColor: colors.border,
  borderWidth: 1,
  borderRadius: 10,
  paddingHorizontal: 12,
  paddingVertical: Platform.OS === 'web' ? 8 : 10,
  fontSize: 14,
});

const TABS: {
  id: OpsTab;
  label: string;
  icon: React.ComponentType<{ size?: number; color?: string }>;
}[] = [
  { id: 'inventory', label: 'Inventory', icon: Package },
  { id: 'procurement', label: 'Procurement', icon: ShoppingCart },
  { id: 'production', label: 'Production', icon: Factory },
  { id: 'labor', label: 'Labor', icon: Users },
];

export default function EnterpriseOperationsScreen() {
  const market = useActiveMarket();
  const { colors } = useTheme();
  const router = useRouter();
  const activeOrgId = useEnterpriseStore((s) => s.activeOrgId);
  const org = useEnterpriseStore((s) => s.organizations.find((o) => o.id === activeOrgId));

  const [tab, setTab] = useState<OpsTab>('inventory');
  const [bundle, setBundle] = useState<ErpOpsBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Forms
  const [itemName, setItemName] = useState('');
  const [itemSku, setItemSku] = useState('');
  const [itemUnit, setItemUnit] = useState('kg');
  const [itemCategory, setItemCategory] = useState<InventoryItem['category']>('input');
  const [moveItem, setMoveItem] = useState<string | null>(null);
  const [moveQty, setMoveQty] = useState('');
  const [moveType, setMoveType] = useState<'receipt' | 'issue'>('receipt');

  const [poSupplier, setPoSupplier] = useState('');
  const [poNumber, setPoNumber] = useState('');
  const [poDesc, setPoDesc] = useState('');
  const [poQty, setPoQty] = useState('');
  const [poCost, setPoCost] = useState('');

  const [batchCode, setBatchCode] = useState('');
  const [batchProduct, setBatchProduct] = useState('');
  const [batchInputQty, setBatchInputQty] = useState('');
  const [batchOutputQty, setBatchOutputQty] = useState('');

  const [laborWorker, setLaborWorker] = useState('');
  const [laborTask, setLaborTask] = useState('');
  const [laborHours, setLaborHours] = useState('');
  const [laborCost, setLaborCost] = useState('');

  const refresh = useCallback(async () => {
    if (!activeOrgId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const data = await hydrateErpOps(activeOrgId);
    setBundle(data);
    setSyncError(data ? null : 'unavailable');
    setLoading(false);
  }, [activeOrgId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const run = useCallback(
    async (fn: () => Promise<{ ok: boolean; error?: string }>) => {
      setBusy(true);
      const r = await fn();
      if (!r.ok) setSyncError(r.error ?? 'failed');
      await refresh();
      setBusy(false);
    },
    [refresh]
  );

  const styles = useMemo(() => makeStyles(colors), [colors]);
  const inp = input(colors);

  const lowStock = useMemo(
    () =>
      (bundle?.items ?? []).filter(
        (i) => i.reorder_level != null && i.quantity_on_hand <= i.reorder_level
      ),
    [bundle]
  );

  const statusIcon = (s: string) => {
    if (s === 'received' || s === 'completed' || s === 'approved')
      return <CheckCircle2 size={13} color={COLORS.success} />;
    if (s === 'cancelled' || s === 'failed')
      return <AlertTriangle size={13} color={COLORS.error} />;
    return <Clock size={13} color={colors.textMute} />;
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Back">
            <ArrowLeft size={22} color={colors.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.text }]}>Operations</Text>
            <Text style={[styles.subtitle, { color: colors.textMute }]}>
              {org?.name ?? activeOrgId} · live org data
            </Text>
          </View>
          {busy && <ActivityIndicator size="small" color={colors.primary} />}
        </View>

        <View style={styles.tabBar}>
          {TABS.map(({ id, label, icon: Icon }) => (
            <TouchableOpacity
              key={id}
              style={[
                styles.tab,
                tab === id && { backgroundColor: colors.primaryLight, borderColor: colors.primary },
              ]}
              onPress={() => setTab(id)}
            >
              <Icon size={15} color={tab === id ? colors.primary : colors.textMute} />
              <Text
                style={[styles.tabText, { color: tab === id ? colors.primary : colors.textMute }]}
              >
                {label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {syncError && (
          <View style={[styles.errorBar, { borderColor: withAlpha(COLORS.error, 0.251) }]}>
            <Text style={{ color: COLORS.error, fontSize: 12 }}>
              {syncError === 'unavailable'
                ? 'No backend data — sign in with an org membership to load operations.'
                : `Sync error: ${syncError}`}
            </Text>
          </View>
        )}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.content}>
            {tab === 'inventory' && (
              <View style={styles.section}>
                {lowStock.length > 0 && (
                  <View
                    style={[styles.warnCard, { borderColor: withAlpha(COLORS.amber[500], 0.251) }]}
                  >
                    <AlertTriangle size={15} color={COLORS.amber[500]} />
                    <Text style={[styles.warnText, { color: colors.text }]}>
                      {lowStock.length} item{lowStock.length > 1 ? 's' : ''} at/below reorder level
                    </Text>
                  </View>
                )}

                <Text style={[styles.groupLabel, { color: colors.textMute }]}>ADD ITEM</Text>
                <TextInput
                  style={inp}
                  placeholder="Item name"
                  value={itemName}
                  onChangeText={setItemName}
                />
                <View style={styles.row}>
                  <TextInput
                    style={[inp, { flex: 1 }]}
                    placeholder="SKU"
                    value={itemSku}
                    onChangeText={setItemSku}
                  />
                  <TextInput
                    style={[inp, { flex: 1 }]}
                    placeholder="Unit"
                    value={itemUnit}
                    onChangeText={setItemUnit}
                  />
                </View>
                <View style={styles.chipRow}>
                  {(['input', 'produce', 'supply', 'equipment_part', 'other'] as const).map((c) => (
                    <TouchableOpacity
                      key={c}
                      style={[
                        styles.chip,
                        itemCategory === c && { backgroundColor: colors.primary },
                      ]}
                      onPress={() => setItemCategory(c)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: itemCategory === c ? COLORS.cardLight : colors.text },
                        ]}
                      >
                        {c}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TouchableOpacity
                  style={[styles.btn, { backgroundColor: colors.primary }]}
                  onPress={() =>
                    run(async () => {
                      const r = await addInventoryItem(activeOrgId, {
                        name: itemName.trim(),
                        sku: itemSku || null,
                        unit: itemUnit,
                        category: itemCategory,
                      });
                      if (r.ok) {
                        setItemName('');
                        setItemSku('');
                      }
                      return r;
                    })
                  }
                >
                  <Plus size={15} color={COLORS.cardLight} />
                  <Text style={styles.btnText}>Add item</Text>
                </TouchableOpacity>

                <Text style={[styles.groupLabel, { color: colors.textMute, marginTop: 16 }]}>
                  STOCK ({bundle?.items.length ?? 0})
                </Text>
                {(bundle?.items ?? []).map((item) => {
                  const low =
                    item.reorder_level != null && item.quantity_on_hand <= item.reorder_level;
                  return (
                    <View
                      key={item.id}
                      style={[styles.card, low && { borderColor: COLORS.amber[500] }]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.cardTitle, { color: colors.text }]}>{item.name}</Text>
                        <Text style={[styles.cardMeta, { color: colors.textMute }]}>
                          {item.sku ?? 'no SKU'} · {item.category} · {item.quantity_on_hand}{' '}
                          {item.unit}
                          {item.unit_cost != null
                            ? ` · ${formatMoney(item.unit_cost, market, { form: 'code' })}`
                            : ''}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => setMoveItem(moveItem === item.id ? null : item.id)}
                      >
                        <Text style={[styles.linkBtn, { color: colors.primary }]}>Move</Text>
                      </TouchableOpacity>
                      {moveItem === item.id && (
                        <View style={styles.inlineForm}>
                          <View style={styles.chipRow}>
                            {(['receipt', 'issue'] as const).map((t) => (
                              <TouchableOpacity
                                key={t}
                                style={[
                                  styles.chip,
                                  moveType === t && { backgroundColor: colors.primary },
                                ]}
                                onPress={() => setMoveType(t)}
                              >
                                <Text
                                  style={[
                                    styles.chipText,
                                    { color: moveType === t ? COLORS.cardLight : colors.text },
                                  ]}
                                >
                                  {t}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                          <View style={styles.row}>
                            <TextInput
                              style={[inp, { flex: 1 }]}
                              placeholder="Qty (+/-)"
                              value={moveQty}
                              onChangeText={setMoveQty}
                              keyboardType="numeric"
                            />
                            <TouchableOpacity
                              style={[styles.btnSmall, { backgroundColor: colors.primary }]}
                              onPress={() =>
                                run(async () => {
                                  const r = await recordMovement(activeOrgId, {
                                    item_id: item.id,
                                    movement_type: moveType,
                                    quantity:
                                      moveType === 'receipt'
                                        ? Math.abs(Number(moveQty) || 0)
                                        : -Math.abs(Number(moveQty) || 0),
                                  });
                                  if (r.ok) {
                                    setMoveQty('');
                                    setMoveItem(null);
                                  }
                                  return r;
                                })
                              }
                            >
                              <Text style={styles.btnText}>Post</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })}
                {(bundle?.items.length ?? 0) === 0 && (
                  <Text style={[styles.emptyText, { color: colors.textMute }]}>
                    No inventory items yet.
                  </Text>
                )}
              </View>
            )}

            {tab === 'procurement' && (
              <View style={styles.section}>
                <Text style={[styles.groupLabel, { color: colors.textMute }]}>
                  NEW PURCHASE ORDER
                </Text>
                <TextInput
                  style={inp}
                  placeholder="PO number (e.g. PO-2026-001)"
                  value={poNumber}
                  onChangeText={setPoNumber}
                />
                <TextInput
                  style={inp}
                  placeholder="Supplier name"
                  value={poSupplier}
                  onChangeText={setPoSupplier}
                />
                <TextInput
                  style={inp}
                  placeholder="Line description (e.g. CAN 17:17 fertilizer)"
                  value={poDesc}
                  onChangeText={setPoDesc}
                />
                <View style={styles.row}>
                  <TextInput
                    style={[inp, { flex: 1 }]}
                    placeholder="Qty"
                    value={poQty}
                    onChangeText={setPoQty}
                    keyboardType="numeric"
                  />
                  <TextInput
                    style={[inp, { flex: 1 }]}
                    placeholder="Unit cost KES"
                    value={poCost}
                    onChangeText={setPoCost}
                    keyboardType="numeric"
                  />
                </View>
                <TouchableOpacity
                  style={[styles.btn, { backgroundColor: colors.primary }]}
                  onPress={() =>
                    run(async () => {
                      const r = await createPurchaseOrder(activeOrgId, {
                        po_number: poNumber.trim(),
                        supplier_name: poSupplier.trim(),
                        total_cost: poCost ? Number(poCost) * (Number(poQty) || 1) : null,
                        lines: poDesc.trim()
                          ? [
                              {
                                description: poDesc.trim(),
                                quantity: Number(poQty) || 1,
                                unit_cost: poCost ? Number(poCost) : null,
                              },
                            ]
                          : [],
                      });
                      if (r.ok) {
                        setPoNumber('');
                        setPoSupplier('');
                        setPoDesc('');
                        setPoQty('');
                        setPoCost('');
                      }
                      return r;
                    })
                  }
                >
                  <Plus size={15} color={COLORS.cardLight} />
                  <Text style={styles.btnText}>Create PO</Text>
                </TouchableOpacity>

                <Text style={[styles.groupLabel, { color: colors.textMute, marginTop: 16 }]}>
                  ORDERS ({bundle?.purchaseOrders.length ?? 0})
                </Text>
                {(bundle?.purchaseOrders ?? []).map((po: PurchaseOrder) => (
                  <View key={po.id} style={styles.card}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardTitle, { color: colors.text }]}>
                        {po.po_number} — {po.supplier_name}
                      </Text>
                      <Text style={[styles.cardMeta, { color: colors.textMute }]}>
                        {po.status} · {po.currency} {po.total_cost?.toLocaleString() ?? '—'}
                        {po.expected_at ? ` · due ${po.expected_at}` : ''}
                      </Text>
                    </View>
                    <View style={styles.statusRow}>
                      {statusIcon(po.status)}
                      {po.status === 'draft' && (
                        <TouchableOpacity
                          onPress={() =>
                            run(() => updatePurchaseOrderStatus(activeOrgId, po.id, 'sent'))
                          }
                        >
                          <Text style={[styles.linkBtn, { color: colors.primary }]}>Send</Text>
                        </TouchableOpacity>
                      )}
                      {po.status === 'sent' && (
                        <TouchableOpacity
                          onPress={() =>
                            run(() => updatePurchaseOrderStatus(activeOrgId, po.id, 'approved'))
                          }
                        >
                          <Text style={[styles.linkBtn, { color: colors.primary }]}>Approve</Text>
                        </TouchableOpacity>
                      )}
                      {(po.status === 'approved' || po.status === 'partially_received') && (
                        <TouchableOpacity
                          onPress={() =>
                            run(() => updatePurchaseOrderStatus(activeOrgId, po.id, 'received'))
                          }
                        >
                          <Text style={[styles.linkBtn, { color: colors.primary }]}>Receive</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                ))}
                {(bundle?.purchaseOrders.length ?? 0) === 0 && (
                  <Text style={[styles.emptyText, { color: colors.textMute }]}>
                    No purchase orders yet.
                  </Text>
                )}
              </View>
            )}

            {tab === 'production' && (
              <View style={styles.section}>
                <Text style={[styles.groupLabel, { color: colors.textMute }]}>
                  NEW PRODUCTION BATCH
                </Text>
                <TextInput
                  style={inp}
                  placeholder="Batch code (e.g. DRY-2026-014)"
                  value={batchCode}
                  onChangeText={setBatchCode}
                />
                <TextInput
                  style={inp}
                  placeholder="Product (e.g. Maize dry milling)"
                  value={batchProduct}
                  onChangeText={setBatchProduct}
                />
                <View style={styles.row}>
                  <TextInput
                    style={[inp, { flex: 1 }]}
                    placeholder="Input qty"
                    value={batchInputQty}
                    onChangeText={setBatchInputQty}
                    keyboardType="numeric"
                  />
                  <TextInput
                    style={[inp, { flex: 1 }]}
                    placeholder="Output qty"
                    value={batchOutputQty}
                    onChangeText={setBatchOutputQty}
                    keyboardType="numeric"
                  />
                </View>
                <TouchableOpacity
                  style={[styles.btn, { backgroundColor: colors.primary }]}
                  onPress={() =>
                    run(async () => {
                      const r = await createProductionBatch(activeOrgId, {
                        batch_code: batchCode.trim(),
                        product_name: batchProduct.trim(),
                        input_quantity: batchInputQty ? Number(batchInputQty) : null,
                        output_quantity: batchOutputQty ? Number(batchOutputQty) : null,
                      });
                      if (r.ok) {
                        setBatchCode('');
                        setBatchProduct('');
                        setBatchInputQty('');
                        setBatchOutputQty('');
                      }
                      return r;
                    })
                  }
                >
                  <Plus size={15} color={COLORS.cardLight} />
                  <Text style={styles.btnText}>Create batch</Text>
                </TouchableOpacity>

                <Text style={[styles.groupLabel, { color: colors.textMute, marginTop: 16 }]}>
                  BATCHES ({bundle?.batches.length ?? 0})
                </Text>
                {(bundle?.batches ?? []).map((b: ProductionBatch) => (
                  <View key={b.id} style={styles.card}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardTitle, { color: colors.text }]}>
                        {b.batch_code} — {b.product_name}
                      </Text>
                      <Text style={[styles.cardMeta, { color: colors.textMute }]}>
                        {b.status} · in {b.input_quantity ?? '—'} → out {b.output_quantity ?? '—'}{' '}
                        {b.unit}
                        {b.operator_name ? ` · ${b.operator_name}` : ''}
                      </Text>
                    </View>
                    <View style={styles.statusRow}>
                      {statusIcon(b.status)}
                      {b.status === 'planned' && (
                        <TouchableOpacity
                          onPress={() =>
                            run(() =>
                              updateProductionBatchStatus(activeOrgId, b.id, 'in_progress', {
                                started_at: new Date().toISOString(),
                              })
                            )
                          }
                        >
                          <Text style={[styles.linkBtn, { color: colors.primary }]}>Start</Text>
                        </TouchableOpacity>
                      )}
                      {b.status === 'in_progress' && (
                        <TouchableOpacity
                          onPress={() =>
                            run(() =>
                              updateProductionBatchStatus(activeOrgId, b.id, 'completed', {
                                completed_at: new Date().toISOString(),
                              })
                            )
                          }
                        >
                          <Text style={[styles.linkBtn, { color: colors.primary }]}>Complete</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                ))}
                {(bundle?.batches.length ?? 0) === 0 && (
                  <Text style={[styles.emptyText, { color: colors.textMute }]}>
                    No production batches yet.
                  </Text>
                )}
              </View>
            )}

            {tab === 'labor' && (
              <View style={styles.section}>
                <Text style={[styles.groupLabel, { color: colors.textMute }]}>LOG SHIFT</Text>
                <TextInput
                  style={inp}
                  placeholder="Worker name"
                  value={laborWorker}
                  onChangeText={setLaborWorker}
                />
                <TextInput
                  style={inp}
                  placeholder="Task (e.g. Cherry picking)"
                  value={laborTask}
                  onChangeText={setLaborTask}
                />
                <View style={styles.row}>
                  <TextInput
                    style={[inp, { flex: 1 }]}
                    placeholder="Hours"
                    value={laborHours}
                    onChangeText={setLaborHours}
                    keyboardType="numeric"
                  />
                  <TextInput
                    style={[inp, { flex: 1 }]}
                    placeholder="Cost KES"
                    value={laborCost}
                    onChangeText={setLaborCost}
                    keyboardType="numeric"
                  />
                </View>
                <TouchableOpacity
                  style={[styles.btn, { backgroundColor: colors.primary }]}
                  onPress={() =>
                    run(async () => {
                      const r = await addLaborShift(activeOrgId, {
                        worker_name: laborWorker.trim(),
                        task: laborTask.trim(),
                        shift_date: new Date().toISOString().slice(0, 10),
                        hours: laborHours ? Number(laborHours) : null,
                        cost: laborCost ? Number(laborCost) : null,
                      });
                      if (r.ok) {
                        setLaborWorker('');
                        setLaborTask('');
                        setLaborHours('');
                        setLaborCost('');
                      }
                      return r;
                    })
                  }
                >
                  <Plus size={15} color={COLORS.cardLight} />
                  <Text style={styles.btnText}>Log shift</Text>
                </TouchableOpacity>

                <Text style={[styles.groupLabel, { color: colors.textMute, marginTop: 16 }]}>
                  SHIFTS ({bundle?.labor.length ?? 0})
                </Text>
                {(bundle?.labor ?? []).slice(0, 50).map((l) => (
                  <View key={l.id} style={styles.card}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardTitle, { color: colors.text }]}>
                        {l.worker_name}
                      </Text>
                      <Text style={[styles.cardMeta, { color: colors.textMute }]}>
                        {l.task} · {l.shift_date}
                        {l.hours != null ? ` · ${l.hours}h` : ''}
                        {l.cost != null
                          ? ` · ${formatMoney(l.cost, market, { form: 'code' })}`
                          : ''}
                        {l.crew ? ` · ${l.crew}` : ''}
                      </Text>
                    </View>
                  </View>
                ))}
                {(bundle?.labor.length ?? 0) === 0 && (
                  <Text style={[styles.emptyText, { color: colors.textMute }]}>
                    No labor shifts logged.
                  </Text>
                )}
              </View>
            )}
          </ScrollView>
        )}
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

function makeStyles(colors: any) {
  return StyleSheet.create({
    safe: { flex: 1 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    title: { fontSize: 20, fontWeight: '700' },
    subtitle: { fontSize: 12, marginTop: 1 },
    tabBar: {
      flexDirection: 'row',
      gap: 8,
      padding: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    tab: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    tabText: { fontSize: 12, fontWeight: '600' },
    errorBar: {
      margin: 12,
      marginBottom: 0,
      borderWidth: 1,
      borderRadius: 10,
      padding: 10,
      borderStyle: 'dashed',
    },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    content: { padding: 16, paddingBottom: 40 },
    section: {},
    groupLabel: {
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.8,
      marginBottom: 8,
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.card,
      borderRadius: 12,
      padding: 12,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    cardTitle: { fontSize: 14, fontWeight: '600' },
    cardMeta: { fontSize: 11, marginTop: 2 },
    row: { flexDirection: 'row', gap: 8 },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    chipText: { fontSize: 11, fontWeight: '600' },
    btn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      borderRadius: 10,
      paddingVertical: 11,
      marginTop: 4,
    },
    btnSmall: {
      borderRadius: 8,
      paddingHorizontal: 14,
      paddingVertical: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    btnText: { color: COLORS.cardLight, fontWeight: '700', fontSize: 13 },
    linkBtn: { fontSize: 12, fontWeight: '700' },
    statusRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    inlineForm: { marginTop: 8, gap: 8, flex: 1 },
    warnCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderWidth: 1,
      borderRadius: 10,
      padding: 10,
      marginBottom: 12,
    },
    warnText: { fontSize: 12, flex: 1 },
    emptyText: { fontSize: 13, textAlign: 'center', marginTop: 12 },
  });
}
