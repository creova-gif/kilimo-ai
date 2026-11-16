/**
 * Kilimo AI — enterprise delivery → Supabase sync.
 *
 * Writes wet-mill intake deliveries into public.enterprise_deliveries
 * (supabase/migrations/20261023000000_enterprise_cooperative_erp.sql).
 * Store org/factory ids are slugs ('org-coop-01'), so they are resolved to
 * organization UUIDs via the organizations.code lookup. client_id carries
 * the store's clientId so the unique (organization_id, client_id)
 * constraint makes retries idempotent.
 */

import { supabase } from '../supabase';
import { useEnterpriseStore, type EnterpriseDelivery } from '../../store/useEnterpriseStore';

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

export async function syncEnterpriseDelivery(deliveryId: string): Promise<{ ok: boolean; error?: string }> {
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
