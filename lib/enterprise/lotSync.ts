/**
 * RillField — EUDR lot → Supabase sync.
 *
 * Persists SourcedLot records into public.eudr_lots
 * (supabase/migrations/20261123000000_eudr_lots.sql) and hydrates the
 * active org's lots into the enterprise store on entry.
 *
 * Same contract as memberSync.ts: local state is UI truth, pushes are
 * best-effort upserts on (organization_id, lot_number), seed lots never
 * leave the device. Store LotStatus values map onto the server enum.
 */

import { supabase } from '../supabase';
import { resolveOrgUuid } from './deliverySync';
import { useKilimoStore } from '../../store/useKilimoStore';
import {
  useEnterpriseStore,
  type SourcedLot,
  type LotStatus,
} from '../../store/useEnterpriseStore';

const STORE_TO_SERVER_STATUS: Record<LotStatus, string> = {
  registered: 'intake',
  processing: 'tracing',
  cupped: 'tracing',
  ready_for_export: 'ready',
  shipped: 'shipped',
};

const SERVER_TO_STORE_STATUS: Record<string, LotStatus> = {
  intake: 'registered',
  tracing: 'processing',
  ready: 'ready_for_export',
  shipped: 'shipped',
  blocked: 'processing',
};

function enqueueLotRetry(lotNumber: string): void {
  const kilimo = useKilimoStore.getState();
  const alreadyQueued = kilimo.syncQueue.some(
    (item) => item.type === 'eudr_lot' && (item.payload as any)?.lotNumber === lotNumber
  );
  if (alreadyQueued) return;
  kilimo.enqueueAction({ type: 'eudr_lot', payload: { lotNumber } });
}

function lotToRow(lot: SourcedLot, orgUuid: string, exporterUuid: string | null) {
  return {
    organization_id: orgUuid,
    lot_number: lot.lotNumber,
    crop_variety: lot.variety,
    season: lot.lotNumber.match(/\d{4}/)?.[0] ?? 'unknown',
    exporter_org_id: exporterUuid,
    status: STORE_TO_SERVER_STATUS[lot.status] ?? 'intake',
    plots_total: lot.eudrLocation?.polygonCoordinates ? 1 : 0,
    plots_geolocated: lot.eudrLocation?.polygonCoordinates?.length ? 1 : 0,
    members_consented: 0,
    deforestation_clear: lot.eudrLocation?.verifiedDeforestationFree ?? null,
    child_labor_clear: lot.childLaborClear ?? null,
    // gap_reasons is server-owned (audit pipeline computes it); omitting it
    // from the upsert preserves existing values instead of wiping them.
    notes: `grade:${lot.grade} bags:${lot.bagCount} moisture:${lot.moisturePct} polygon:${lot.eudrLocation?.polygonId ?? ''}`,
    updated_at: new Date().toISOString(),
  };
}

function rowToLot(
  r: any,
  store: ReturnType<typeof useEnterpriseStore.getState>
): SourcedLot | null {
  // Hydrated lots can't reconstruct the full client shape (cupping scores,
  // checksums) — minimal honest fields; full detail loads when the owning
  // device syncs its richer local copy.
  return {
    id: `srv-${r.id}`,
    lotNumber: r.lot_number,
    exporterOrgId:
      store.organizations.find((o) => o.id === r.organization_id)?.id ?? r.organization_id,
    coopOrgId: r.organization_id,
    wetMillId: '',
    coopName: '',
    wetMillName: '',
    commodity: 'coffee',
    grade: 'AA',
    variety: r.crop_variety ?? '',
    bagCount: 0,
    netParchmentWeightKg: 0,
    cherryEquivalentKg: 0,
    moisturePct: 0,
    status: SERVER_TO_STORE_STATUS[r.status] ?? 'registered',
    eudrLocation: {
      polygonId: `srv-${r.id}`,
      centroidLatitude: 0,
      centroidLongitude: 0,
      verifiedDeforestationFree: r.deforestation_clear ?? false,
      assessmentDate: r.updated_at,
      assessmentAuthority: 'server',
    },
    certificateOfOriginChecksum: '',
    createdAt: r.created_at,
    eudrGaps: Array.isArray(r.gap_reasons) ? r.gap_reasons : [],
    plotsTotal: r.plots_total ?? 0,
    plotsGeolocated: r.plots_geolocated ?? 0,
    membersConsented: r.members_consented ?? 0,
    childLaborClear: r.child_labor_clear ?? null,
  };
}

export async function pushEudrLot(lotNumber: string): Promise<boolean> {
  if (!supabase) return true;
  const lot = useEnterpriseStore.getState().lots.find((l) => l.lotNumber === lotNumber);
  if (!lot) return true;

  const orgUuid = await resolveOrgUuid(lot.coopOrgId || lot.exporterOrgId);
  if (!orgUuid) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      enqueueLotRetry(lotNumber);
      return false;
    }
    return true;
  }
  const exporterUuid = lot.exporterOrgId ? await resolveOrgUuid(lot.exporterOrgId) : null;

  const { error } = await supabase
    .from('eudr_lots')
    .upsert(lotToRow(lot, orgUuid, exporterUuid), { onConflict: 'organization_id,lot_number' });
  if (error) {
    console.warn('[eudr_lots] push failed:', error.message);
    enqueueLotRetry(lotNumber);
    return false;
  }
  return true;
}

export async function hydrateEudrLots(): Promise<number> {
  if (!supabase) return 0;
  const state = useEnterpriseStore.getState();
  const activeOrg = state.organizations.find((o) => o.id === state.activeOrgId);
  if (!activeOrg) return 0;
  const orgUuid = await resolveOrgUuid(activeOrg.id);
  if (!orgUuid) return 0;

  const { data, error } = await supabase
    .from('eudr_lots')
    .select('*')
    .eq('organization_id', orgUuid)
    .order('created_at', { ascending: false })
    .limit(500);
  if (error || !data?.length) return 0;

  const localNumbers = new Set(state.lots.map((l) => l.lotNumber));
  const fresh = data
    .filter((r: any) => !localNumbers.has(r.lot_number))
    .map((r: any) => rowToLot(r, state))
    .filter(Boolean) as SourcedLot[];

  // Server-owned EUDR evidence (gap_reasons, consent/plot aggregates) must
  // reach lots this device already has — merge those fields onto the local
  // copy without touching richer client-side detail.
  const serverByNumber = new Map<string, any>(data.map((r: any) => [r.lot_number, r]));
  const merged = state.lots.map((lot) => {
    const r = serverByNumber.get(lot.lotNumber);
    if (!r) return lot;
    const eudrGaps = Array.isArray(r.gap_reasons) ? r.gap_reasons : lot.eudrGaps;
    const plotsTotal = r.plots_total ?? lot.plotsTotal;
    const plotsGeolocated = r.plots_geolocated ?? lot.plotsGeolocated;
    const membersConsented = r.members_consented ?? lot.membersConsented;
    const childLaborClear = r.child_labor_clear ?? lot.childLaborClear;
    const deforestationClear = r.deforestation_clear;
    if (
      eudrGaps === lot.eudrGaps &&
      plotsTotal === lot.plotsTotal &&
      plotsGeolocated === lot.plotsGeolocated &&
      membersConsented === lot.membersConsented &&
      childLaborClear === lot.childLaborClear &&
      (deforestationClear === null ||
        deforestationClear === undefined ||
        deforestationClear === lot.eudrLocation.verifiedDeforestationFree)
    ) {
      return lot;
    }
    return {
      ...lot,
      eudrGaps,
      plotsTotal,
      plotsGeolocated,
      membersConsented,
      childLaborClear,
      eudrLocation:
        deforestationClear === null || deforestationClear === undefined
          ? lot.eudrLocation
          : { ...lot.eudrLocation, verifiedDeforestationFree: deforestationClear },
    };
  });

  if (fresh.length || merged.some((l, i) => l !== state.lots[i])) {
    useEnterpriseStore.setState((_s) => ({ lots: [...fresh, ...merged] }));
  }
  return fresh.length;
}
