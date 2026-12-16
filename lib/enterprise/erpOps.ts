/**
 * ERP operations sync — inventory, procurement, production, labor.
 * Org-scoped tables (supabase/migrations/20261204000000_erp_operations.sql);
 * org slugs resolve to UUIDs via resolveOrgUuid (same as deliverySync).
 * RLS enforces membership via is_org_member(); the client never sends
 * organization_id as authority — it is resolved server-side shape.
 */

import { supabase } from '../supabase';
import { resolveOrgUuid } from './deliverySync';

export type SyncResult = { ok: boolean; error?: string };

export type InventoryItem = {
  id: string;
  organization_id: string;
  sku: string | null;
  name: string;
  category: 'input' | 'produce' | 'supply' | 'equipment_part' | 'other';
  unit: string;
  quantity_on_hand: number;
  reorder_level: number | null;
  unit_cost: number | null;
  currency: string;
  location_note: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type InventoryMovement = {
  id: string;
  organization_id: string;
  item_id: string;
  movement_type: 'receipt' | 'issue' | 'adjustment' | 'sale' | 'transfer' | 'loss';
  quantity: number;
  unit_cost: number | null;
  currency: string;
  reference_type: string | null;
  reference_id: string | null;
  notes: string | null;
  moved_by: string | null;
  moved_at: string;
  created_at: string;
};

export type PurchaseOrder = {
  id: string;
  organization_id: string;
  po_number: string;
  supplier_name: string;
  status: 'draft' | 'sent' | 'approved' | 'partially_received' | 'received' | 'cancelled';
  currency: string;
  total_cost: number | null;
  expected_at: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type PurchaseOrderLine = {
  id: string;
  purchase_order_id: string;
  organization_id: string;
  item_id: string | null;
  description: string;
  quantity: number;
  unit: string;
  unit_cost: number | null;
  received_quantity: number;
  created_at: string;
};

export type ProductionBatch = {
  id: string;
  organization_id: string;
  batch_code: string;
  product_name: string;
  input_item_id: string | null;
  input_quantity: number | null;
  output_item_id: string | null;
  output_quantity: number | null;
  unit: string;
  status: 'planned' | 'in_progress' | 'completed' | 'failed' | 'cancelled';
  started_at: string | null;
  completed_at: string | null;
  operator_name: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type LaborShift = {
  id: string;
  organization_id: string;
  worker_name: string;
  role: string | null;
  task: string;
  shift_date: string;
  hours: number | null;
  cost: number | null;
  currency: string;
  crew: string | null;
  notes: string | null;
  recorded_by: string | null;
  created_at: string;
};

export type ErpOpsBundle = {
  items: InventoryItem[];
  movements: InventoryMovement[];
  purchaseOrders: PurchaseOrder[];
  poLines: PurchaseOrderLine[];
  batches: ProductionBatch[];
  labor: LaborShift[];
};

async function orgId(orgSlug: string): Promise<string | null> {
  return resolveOrgUuid(orgSlug);
}

async function insertRow(table: string, row: Record<string, unknown>): Promise<SyncResult> {
  if (!supabase) return { ok: false, error: 'supabase_not_configured' };
  const { error } = await supabase.from(table).insert(row);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Writes — all resolve the org slug to a UUID first.
// ---------------------------------------------------------------------------

export async function addInventoryItem(
  orgSlug: string,
  input: {
    sku?: string | null;
    name: string;
    category?: InventoryItem['category'];
    unit?: string;
    quantity_on_hand?: number;
    reorder_level?: number | null;
    unit_cost?: number | null;
    currency?: string;
    location_note?: string | null;
    notes?: string | null;
  }
): Promise<SyncResult> {
  const organization_id = await orgId(orgSlug);
  if (!organization_id) return { ok: false, error: 'organization_unresolved' };
  return insertRow('inventory_items', {
    id: crypto.randomUUID(),
    organization_id,
    sku: input.sku ?? null,
    name: input.name,
    category: input.category ?? 'input',
    unit: input.unit ?? 'kg',
    quantity_on_hand: input.quantity_on_hand ?? 0,
    reorder_level: input.reorder_level ?? null,
    unit_cost: input.unit_cost ?? null,
    currency: input.currency ?? 'KES',
    location_note: input.location_note ?? null,
    notes: input.notes ?? null,
  });
}

export async function recordMovement(
  orgSlug: string,
  input: {
    item_id: string;
    movement_type: InventoryMovement['movement_type'];
    quantity: number;
    unit_cost?: number | null;
    currency?: string;
    reference_type?: string | null;
    reference_id?: string | null;
    notes?: string | null;
  }
): Promise<SyncResult> {
  const organization_id = await orgId(orgSlug);
  if (!organization_id) return { ok: false, error: 'organization_unresolved' };
  return insertRow('inventory_movements', {
    id: crypto.randomUUID(),
    organization_id,
    item_id: input.item_id,
    movement_type: input.movement_type,
    quantity: input.quantity,
    unit_cost: input.unit_cost ?? null,
    currency: input.currency ?? 'KES',
    reference_type: input.reference_type ?? null,
    reference_id: input.reference_id ?? null,
    notes: input.notes ?? null,
  });
}

export async function createPurchaseOrder(
  orgSlug: string,
  input: {
    po_number: string;
    supplier_name: string;
    currency?: string;
    total_cost?: number | null;
    expected_at?: string | null;
    notes?: string | null;
    lines?: {
      item_id?: string | null;
      description: string;
      quantity: number;
      unit?: string;
      unit_cost?: number | null;
    }[];
  }
): Promise<SyncResult> {
  const organization_id = await orgId(orgSlug);
  if (!organization_id) return { ok: false, error: 'organization_unresolved' };
  if (!supabase) return { ok: false, error: 'supabase_not_configured' };

  const poId = crypto.randomUUID();
  const { error: poErr } = await supabase.from('purchase_orders').insert({
    id: poId,
    organization_id,
    po_number: input.po_number,
    supplier_name: input.supplier_name,
    status: 'draft',
    currency: input.currency ?? 'KES',
    total_cost: input.total_cost ?? null,
    expected_at: input.expected_at ?? null,
    notes: input.notes ?? null,
  });
  if (poErr) return { ok: false, error: poErr.message };

  const lines = input.lines ?? [];
  if (lines.length > 0) {
    const { error: lineErr } = await supabase.from('purchase_order_lines').insert(
      lines.map((l) => ({
        id: crypto.randomUUID(),
        purchase_order_id: poId,
        organization_id,
        item_id: l.item_id ?? null,
        description: l.description,
        quantity: l.quantity,
        unit: l.unit ?? 'kg',
        unit_cost: l.unit_cost ?? null,
        received_quantity: 0,
      }))
    );
    if (lineErr) return { ok: false, error: lineErr.message };
  }
  return { ok: true };
}

export async function updatePurchaseOrderStatus(
  orgSlug: string,
  poId: string,
  status: PurchaseOrder['status']
): Promise<SyncResult> {
  const organization_id = await orgId(orgSlug);
  if (!organization_id) return { ok: false, error: 'organization_unresolved' };
  if (!supabase) return { ok: false, error: 'supabase_not_configured' };
  const { error } = await supabase
    .from('purchase_orders')
    .update({ status })
    .eq('id', poId)
    .eq('organization_id', organization_id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function createProductionBatch(
  orgSlug: string,
  input: {
    batch_code: string;
    product_name: string;
    unit?: string;
    input_item_id?: string | null;
    input_quantity?: number | null;
    output_item_id?: string | null;
    output_quantity?: number | null;
    operator_name?: string | null;
    notes?: string | null;
  }
): Promise<SyncResult> {
  const organization_id = await orgId(orgSlug);
  if (!organization_id) return { ok: false, error: 'organization_unresolved' };
  return insertRow('production_batches', {
    id: crypto.randomUUID(),
    organization_id,
    batch_code: input.batch_code,
    product_name: input.product_name,
    unit: input.unit ?? 'kg',
    input_item_id: input.input_item_id ?? null,
    input_quantity: input.input_quantity ?? null,
    output_item_id: input.output_item_id ?? null,
    output_quantity: input.output_quantity ?? null,
    operator_name: input.operator_name ?? null,
    notes: input.notes ?? null,
  });
}

export async function updateProductionBatchStatus(
  orgSlug: string,
  batchId: string,
  status: ProductionBatch['status'],
  extra?: { started_at?: string; completed_at?: string; output_quantity?: number }
): Promise<SyncResult> {
  const organization_id = await orgId(orgSlug);
  if (!organization_id) return { ok: false, error: 'organization_unresolved' };
  if (!supabase) return { ok: false, error: 'supabase_not_configured' };
  const patch: Record<string, unknown> = { status };
  if (extra?.started_at) patch.started_at = extra.started_at;
  if (extra?.completed_at) patch.completed_at = extra.completed_at;
  if (extra?.output_quantity != null) patch.output_quantity = extra.output_quantity;
  const { error } = await supabase
    .from('production_batches')
    .update(patch)
    .eq('id', batchId)
    .eq('organization_id', organization_id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function addLaborShift(
  orgSlug: string,
  input: {
    worker_name: string;
    role?: string | null;
    task: string;
    shift_date: string;
    hours?: number | null;
    cost?: number | null;
    currency?: string;
    crew?: string | null;
    notes?: string | null;
  }
): Promise<SyncResult> {
  const organization_id = await orgId(orgSlug);
  if (!organization_id) return { ok: false, error: 'organization_unresolved' };
  return insertRow('labor_shifts', {
    id: crypto.randomUUID(),
    organization_id,
    worker_name: input.worker_name,
    role: input.role ?? null,
    task: input.task,
    shift_date: input.shift_date,
    hours: input.hours ?? null,
    cost: input.cost ?? null,
    currency: input.currency ?? 'KES',
    crew: input.crew ?? null,
    notes: input.notes ?? null,
  });
}

// ---------------------------------------------------------------------------
// Hydration
// ---------------------------------------------------------------------------

export async function hydrateErpOps(orgSlug: string): Promise<ErpOpsBundle | null> {
  const organization_id = await orgId(orgSlug);
  if (!organization_id || !supabase) return null;

  const [items, movements, pos, lines, batches, labor] = await Promise.all([
    supabase
      .from('inventory_items')
      .select('*')
      .eq('organization_id', organization_id)
      .order('name'),
    supabase
      .from('inventory_movements')
      .select('*')
      .eq('organization_id', organization_id)
      .order('moved_at', { ascending: false })
      .limit(500),
    supabase
      .from('purchase_orders')
      .select('*')
      .eq('organization_id', organization_id)
      .order('created_at', { ascending: false })
      .limit(200),
    supabase.from('purchase_order_lines').select('*').eq('organization_id', organization_id),
    supabase
      .from('production_batches')
      .select('*')
      .eq('organization_id', organization_id)
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('labor_shifts')
      .select('*')
      .eq('organization_id', organization_id)
      .order('shift_date', { ascending: false })
      .limit(500),
  ]);

  const firstError =
    items.error ?? movements.error ?? pos.error ?? lines.error ?? batches.error ?? labor.error;
  if (firstError) return null;

  return {
    items: (items.data ?? []) as InventoryItem[],
    movements: (movements.data ?? []) as InventoryMovement[],
    purchaseOrders: (pos.data ?? []) as PurchaseOrder[],
    poLines: (lines.data ?? []) as PurchaseOrderLine[],
    batches: (batches.data ?? []) as ProductionBatch[],
    labor: (labor.data ?? []) as LaborShift[],
  };
}
