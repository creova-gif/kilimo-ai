/**
 * RillField — Soko marketplace → Supabase sync.
 *
 * Persists user-created listings, offers, and fulfillments into
 * public.soko_listings / soko_offers / soko_fulfillments
 * (supabase/migrations/20261122000100_soko_marketplace.sql).
 *
 * Offline-first, same contract as lib/enterprise/deliverySync.ts:
 * local Zustand state is the source of truth for the UI; pushes are
 * best-effort upserts keyed on the client-generated text id, and pulls
 * merge server rows into the store on hydration. Sample listings
 * (source === 'sample') are never pushed — they are local demos.
 *
 * Pushes resolve auth identity server-side-verifiable columns
 * (seller_id / buyer_user_id / seller_user_id) from the JWT user; the
 * denormalized display fields (names, phones) stay as entered.
 */

import { supabase } from '../supabase';
import { useKilimoStore } from '../../store/useKilimoStore';
import {
  useSokoStore,
  type SokoListing,
  type SokoOffer,
  type SokoFulfillment,
} from '../../store/useSokoStore';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type SokoEntity = 'listing' | 'offer' | 'fulfillment';

/**
 * Queue a retry for a failed push. Deduped on (entity, id) so repeated
 * failures don't pile up duplicate queue items.
 */
function enqueueSokoRetry(entity: SokoEntity, id: string): void {
  const kilimo = useKilimoStore.getState();
  const alreadyQueued = kilimo.syncQueue.some(
    (item) =>
      item.type === 'soko_sync' &&
      (item.payload as any)?.entity === entity &&
      (item.payload as any)?.id === id
  );
  if (alreadyQueued) return;
  kilimo.enqueueAction({
    type: 'soko_sync',
    payload: { entity, id },
  });
}

/** Re-dispatch a queued soko_sync item. Throws on failure so the outbox retains it. */
export async function processSokoSyncItem(payload: {
  entity: SokoEntity;
  id: string;
}): Promise<void> {
  const ok =
    payload.entity === 'listing'
      ? await pushSokoListing(payload.id)
      : payload.entity === 'offer'
        ? await pushSokoOffer(payload.id)
        : await pushSokoFulfillment(payload.id);
  if (!ok) throw new Error(`soko_sync failed: ${payload.entity} ${payload.id}`);
}

async function authUserId(): Promise<string | null> {
  if (!supabase) return null;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

function isSample(listing: SokoListing | undefined): boolean {
  return listing?.source === 'sample';
}

// ---------- row mappers ----------

function listingToRow(l: SokoListing, sellerUuid: string | null) {
  return {
    id: l.id,
    seller_id: sellerUuid,
    seller_name: l.sellerName,
    seller_phone: l.sellerPhone,
    seller_location: l.sellerLocation,
    seller_rating: l.sellerRating ?? null,
    is_agro_id_verified: l.isAgroIdVerified,
    category: l.category,
    title_sw: l.titleSw,
    title_en: l.titleEn,
    description_sw: l.descriptionSw,
    description_en: l.descriptionEn,
    crop_type: l.cropType ?? null,
    quantity: l.quantity,
    unit_sw: l.unitSw,
    unit_en: l.unitEn,
    price_per_unit: l.pricePerUnit,
    min_order_qty: l.minOrderQty,
    location: l.location,
    harvest_date: l.harvestDate ?? null,
    images: l.images,
    status: l.status,
    source: 'user',
    updated_at: new Date().toISOString(),
  };
}

function rowToListing(r: any): SokoListing {
  return {
    id: r.id,
    sellerId: r.seller_id ?? '',
    sellerName: r.seller_name,
    sellerPhone: r.seller_phone ?? '',
    sellerLocation: r.seller_location ?? '',
    sellerRating: r.seller_rating ?? undefined,
    isAgroIdVerified: r.is_agro_id_verified ?? false,
    category: r.category,
    titleSw: r.title_sw,
    titleEn: r.title_en,
    descriptionSw: r.description_sw ?? '',
    descriptionEn: r.description_en ?? '',
    cropType: r.crop_type ?? undefined,
    quantity: Number(r.quantity),
    unitSw: r.unit_sw,
    unitEn: r.unit_en,
    pricePerUnit: Number(r.price_per_unit),
    minOrderQty: Number(r.min_order_qty),
    location: r.location ?? '',
    harvestDate: r.harvest_date ?? undefined,
    images: Array.isArray(r.images) ? r.images : [],
    status: r.status,
    source: 'user',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function offerToRow(o: SokoOffer, buyerUuid: string | null, sellerUuid: string | null) {
  return {
    id: o.id,
    listing_id: o.listingId,
    listing_title: o.listingTitle,
    buyer_id: o.buyerId,
    buyer_user_id: buyerUuid,
    buyer_name: o.buyerName,
    buyer_phone: o.buyerPhone,
    seller_id: o.sellerId,
    seller_user_id: sellerUuid,
    seller_name: o.sellerName,
    offered_price_per_unit: o.offeredPricePerUnit,
    requested_qty: o.requestedQty,
    total_amount: o.totalAmount,
    delivery_method: o.deliveryMethod,
    delivery_location: o.deliveryLocation,
    notes: o.notes ?? null,
    status: o.status,
    counter_offer: o.counterOffer ?? null,
    contract_id: o.contractId ?? null,
    fulfillment_id: o.fulfillmentId ?? null,
    updated_at: new Date().toISOString(),
  };
}

function rowToOffer(r: any): SokoOffer {
  return {
    id: r.id,
    listingId: r.listing_id,
    listingTitle: r.listing_title,
    buyerId: r.buyer_id ?? '',
    buyerName: r.buyer_name,
    buyerPhone: r.buyer_phone ?? '',
    sellerId: r.seller_id ?? '',
    sellerName: r.seller_name,
    offeredPricePerUnit: Number(r.offered_price_per_unit),
    requestedQty: Number(r.requested_qty),
    totalAmount: Number(r.total_amount),
    deliveryMethod: r.delivery_method,
    deliveryLocation: r.delivery_location,
    notes: r.notes ?? undefined,
    status: r.status,
    counterOffer: r.counter_offer ?? undefined,
    contractId: r.contract_id ?? undefined,
    fulfillmentId: r.fulfillment_id ?? undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function fulfillmentToRow(f: SokoFulfillment, buyerUuid: string | null, sellerUuid: string | null) {
  return {
    id: f.id,
    offer_id: f.offerId,
    listing_id: f.listingId,
    crop_or_item_name: f.cropOrItemName,
    quantity: f.quantity,
    unit: f.unit,
    buyer_name: f.buyerName,
    buyer_phone: f.buyerPhone,
    buyer_user_id: buyerUuid,
    seller_name: f.sellerName,
    seller_phone: f.sellerPhone,
    seller_user_id: sellerUuid,
    delivery_location: f.deliveryLocation,
    total_tsh: f.totalTsh,
    current_step: f.currentStep,
    step_timestamps: f.stepTimestamps,
    tracking_notes: f.trackingNotes ?? null,
    receipt_checksum: f.receiptChecksum,
    updated_at: new Date().toISOString(),
  };
}

function rowToFulfillment(r: any): SokoFulfillment {
  return {
    id: r.id,
    offerId: r.offer_id,
    listingId: r.listing_id,
    cropOrItemName: r.crop_or_item_name,
    quantity: Number(r.quantity),
    unit: r.unit,
    buyerName: r.buyer_name,
    buyerPhone: r.buyer_phone ?? '',
    sellerName: r.seller_name,
    sellerPhone: r.seller_phone ?? '',
    deliveryLocation: r.delivery_location,
    totalTsh: Number(r.total_tsh),
    currentStep: r.current_step,
    stepTimestamps: r.step_timestamps ?? { confirmedAt: r.created_at },
    trackingNotes: r.tracking_notes ?? undefined,
    receiptChecksum: r.receipt_checksum,
  };
}

// ---------- pushes (best-effort; local state already updated) ----------

export async function pushSokoListing(listingId: string): Promise<boolean> {
  if (!supabase) return true; // not configured — nothing to retry
  const listing = useSokoStore.getState().listings.find((l) => l.id === listingId);
  if (!listing || isSample(listing)) return true;
  const me = await authUserId();
  if (!me) return true;
  // seller_id is the auth user — only the owner may write (RLS enforces too).
  const { error } = await supabase
    .from('soko_listings')
    .upsert(listingToRow(listing, me), { onConflict: 'id' });
  if (error) {
    console.warn('[soko] listing push failed:', error.message);
    enqueueSokoRetry('listing', listingId);
    return false;
  }
  return true;
}

async function sellerUuidFor(offer: SokoOffer): Promise<string | null> {
  // sellerId on real listings is the seller's auth uid; sample sellers are
  // slugs and resolve to null (their offers never reach the server anyway).
  return UUID_RE.test(offer.sellerId) ? offer.sellerId : null;
}

export async function pushSokoOffer(offerId: string): Promise<boolean> {
  if (!supabase) return true;
  const offer = useSokoStore.getState().offers.find((o) => o.id === offerId);
  if (!offer) return true;
  const listing = useSokoStore.getState().listings.find((l) => l.id === offer.listingId);
  if (isSample(listing)) return true; // offers on demo listings stay local
  const me = await authUserId();
  if (!me) return true;
  const sellerUuid = await sellerUuidFor(offer);
  const { error } = await supabase
    .from('soko_offers')
    .upsert(offerToRow(offer, me, sellerUuid), { onConflict: 'id' });
  if (error) {
    console.warn('[soko] offer push failed:', error.message);
    enqueueSokoRetry('offer', offerId);
    return false;
  }
  return true;
}

export async function pushSokoFulfillment(fulfillmentId: string): Promise<boolean> {
  if (!supabase) return true;
  const f = useSokoStore.getState().fulfillments.find((x) => x.id === fulfillmentId);
  if (!f) return true;
  const listing = useSokoStore.getState().listings.find((l) => l.id === f.listingId);
  if (isSample(listing)) return true;
  const me = await authUserId();
  if (!me) return true;
  const offer = useSokoStore.getState().offers.find((o) => o.id === f.offerId);
  const sellerUuid = offer ? await sellerUuidFor(offer) : null;
  const { error } = await supabase
    .from('soko_fulfillments')
    .upsert(fulfillmentToRow(f, me, sellerUuid), { onConflict: 'id' });
  if (error) {
    console.warn('[soko] fulfillment push failed:', error.message);
    enqueueSokoRetry('fulfillment', fulfillmentId);
    return false;
  }
  return true;
}

// ---------- hydration (pull server state into the store) ----------

/**
 * Merges server listings/offers/fulfillments into the local store.
 * Server rows win on conflict for shared entities (offers, fulfillments)
 * because they carry the counterparty's updates; local-only rows (pending
 * pushes that haven't landed yet) are preserved.
 * Returns counts for observability; never throws — offline is normal.
 */
export async function hydrateSoko(): Promise<{
  listings: number;
  offers: number;
  fulfillments: number;
}> {
  const empty = { listings: 0, offers: 0, fulfillments: 0 };
  if (!supabase) return empty;
  const me = await authUserId();
  if (!me) return empty;

  const _store = useSokoStore.getState();

  const [listingsRes, offersRes, fulfillmentsRes] = await Promise.all([
    supabase
      .from('soko_listings')
      .select('*')
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('soko_offers')
      .select('*')
      .or(`buyer_user_id.eq.${me},seller_user_id.eq.${me}`)
      .limit(200),
    supabase
      .from('soko_fulfillments')
      .select('*')
      .or(`buyer_user_id.eq.${me},seller_user_id.eq.${me}`)
      .limit(200),
  ]);

  let listings = 0;
  let offers = 0;
  let fulfillments = 0;

  const remoteListings = (listingsRes.data ?? []).map(rowToListing);
  if (remoteListings.length) {
    useSokoStore.setState((state) => {
      const localIds = new Set(state.listings.map((l) => l.id));
      const merged = [...remoteListings.filter((l) => !localIds.has(l.id)), ...state.listings];
      return { listings: merged };
    });
    listings = remoteListings.length;
  }

  const remoteOffers = (offersRes.data ?? []).map(rowToOffer);
  if (remoteOffers.length) {
    useSokoStore.setState((state) => {
      const byId = new Map(state.offers.map((o) => [o.id, o]));
      for (const o of remoteOffers) byId.set(o.id, { ...byId.get(o.id), ...o });
      return { offers: Array.from(byId.values()) };
    });
    offers = remoteOffers.length;
  }

  const remoteFulfillments = (fulfillmentsRes.data ?? []).map(rowToFulfillment);
  if (remoteFulfillments.length) {
    useSokoStore.setState((state) => {
      const byId = new Map(state.fulfillments.map((f) => [f.id, f]));
      for (const f of remoteFulfillments) byId.set(f.id, { ...byId.get(f.id), ...f });
      return { fulfillments: Array.from(byId.values()) };
    });
    fulfillments = remoteFulfillments.length;
  }

  return { listings, offers, fulfillments };
}
