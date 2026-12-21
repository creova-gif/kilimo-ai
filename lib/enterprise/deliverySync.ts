/**
 * RillField — enterprise delivery → Supabase sync.
 *
 * Writes wet-mill intake deliveries into public.enterprise_deliveries
 * (supabase/migrations/20261023000000_enterprise_cooperative_erp.sql).
 * Store org/factory ids are slugs ('org-coop-01'), so they are resolved to
 * organization UUIDs via the organizations.code lookup. client_id carries
 * the store's clientId so the unique (organization_id, client_id)
 * constraint makes retries idempotent.
 */

import { supabase } from '../supabase';
import {
  useEnterpriseStore,
  type EnterpriseDelivery as _EnterpriseDelivery,
} from '../../store/useEnterpriseStore';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const orgUuidCache = new Map<string, string>();

/** Test hook — clears the slug→UUID resolution cache. */
export function clearOrgUuidCache(): void {
  orgUuidCache.clear();
}

export async function resolveOrgUuid(orgSlug: string): Promise<string | null> {
  if (UUID_RE.test(orgSlug)) return orgSlug;
  const cached = orgUuidCache.get(orgSlug);
  if (cached) return cached;
  if (!supabase) return null;

  const org = useEnterpriseStore.getState().organizations.find((o) => o.id === orgSlug);
  const code = org?.code;
  if (!code) return null;

  const { data, error } = await supabase
    .from('organizations')
    .select('id')
    .eq('code', code)
    .maybeSingle();
  if (error || !data?.id) return null;
  orgUuidCache.set(orgSlug, data.id);
  return data.id;
}

export async function syncEnterpriseDelivery(
  deliveryId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: 'supabase_not_configured' };

  const delivery = useEnterpriseStore
    .getState()
    .deliveries.find((d) => d.id === deliveryId || d.clientId === deliveryId);
  if (!delivery) return { ok: false, error: 'delivery_not_found' };

  const organizationId = await resolveOrgUuid(delivery.organizationId);
  if (!organizationId) return { ok: false, error: 'organization_unresolved' };

  const factoryId = delivery.factoryId ? await resolveOrgUuid(delivery.factoryId) : null;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const row = {
    client_id: delivery.clientId || delivery.id,
    organization_id: organizationId,
    factory_id: factoryId,
    member_number: delivery.memberNumber,
    farmer_name: delivery.farmerName,
    farmer_phone: delivery.farmerPhone || '',
    commodity: delivery.commodity || 'coffee',
    variety: delivery.variety || 'Mixed',
    grade: delivery.grade,
    gross_weight_kg: delivery.grossWeightKg,
    tare_weight_kg: delivery.tareWeightKg || 0,
    net_weight_kg: delivery.netWeightKg,
    unit_price_advance_kes: delivery.unitPriceAdvanceKes || 0,
    total_advance_kes: delivery.totalAdvanceKes || 0,
    moisture_percentage: delivery.moisturePct ?? null,
    clerk_user_id: user?.id ?? null,
    receipt_checksum: delivery.receiptChecksum,
    status: 'received',
  };

  const { error } = await supabase
    .from('enterprise_deliveries')
    .upsert(row, { onConflict: 'organization_id,client_id' });

  if (error) return { ok: false, error: error.message };
  useEnterpriseStore.getState().markDeliverySynced(delivery.id);
  return { ok: true };
}

/**
 * Pull the active org's server-side deliveries into the store so intake
 * recorded on other devices/clerks is visible here. Rows dedupe on
 * client_id — a local copy always wins (it may be queued for push).
 * Additive only: server-side deletions don't propagate in v1.
 * Returns the number of server rows seen; never throws.
 */
export async function hydrateEnterpriseDeliveries(): Promise<number> {
  if (!supabase) return 0;
  const state = useEnterpriseStore.getState();
  const activeOrg = state.organizations.find((o) => o.id === state.activeOrgId);
  if (!activeOrg) return 0;

  const orgUuid = await resolveOrgUuid(activeOrg.id);
  if (!orgUuid) return 0;

  const { data, error } = await supabase
    .from('enterprise_deliveries')
    .select('*')
    .eq('organization_id', orgUuid)
    .order('created_at', { ascending: false })
    .limit(500);
  if (error || !data?.length) return 0;

  // Reverse map factory UUID → store id so hydrated rows keep working with
  // org-scoped UI. resolveOrgUuid caches, so this is cheap after first call.
  const uuidToStoreId = new Map<string, string>();
  for (const org of state.organizations) {
    const uuid = await resolveOrgUuid(org.id);
    if (uuid) uuidToStoreId.set(uuid, org.id);
  }

  const serverRows = data.map((r: any) => ({
    id: `srv-${r.client_id}`,
    clientId: r.client_id,
    organizationId: activeOrg.id,
    factoryId: (r.factory_id && uuidToStoreId.get(r.factory_id)) || '',
    memberNumber: r.member_number,
    farmerName: r.farmer_name,
    farmerPhone: r.farmer_phone ?? '',
    commodity: 'coffee' as const,
    variety: r.variety ?? 'Mixed',
    grade: r.grade,
    grossWeightKg: Number(r.gross_weight_kg),
    tareWeightKg: Number(r.tare_weight_kg ?? 0),
    netWeightKg: Number(r.net_weight_kg),
    unitPriceAdvanceKes: Number(r.unit_price_advance_kes ?? 0),
    totalAdvanceKes: Number(r.total_advance_kes ?? 0),
    moisturePct: r.moisture_percentage != null ? Number(r.moisture_percentage) : undefined,
    clerkUserId: r.clerk_user_id ?? undefined,
    receiptChecksum: r.receipt_checksum,
    syncStatus: 'synced' as const,
    createdAt: r.created_at,
  }));

  useEnterpriseStore.setState((s) => {
    const localClientIds = new Set(s.deliveries.map((d) => d.clientId));
    const fresh = serverRows.filter((r) => !localClientIds.has(r.clientId));
    return { deliveries: [...fresh, ...s.deliveries] };
  });
  return data.length;
}
