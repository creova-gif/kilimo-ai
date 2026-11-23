-- KILIMO AI — Soko marketplace persistence.
--
-- Mirrors store/useSokoStore.ts shapes so the client can hydrate and push
-- without a translation layer. Client-generated text ids are the primary
-- keys (same offline-first pattern as enterprise_deliveries.client_id) so
-- locally created rows keep stable ids across sync retries.
--
-- Sample/demo listings (source = 'sample') NEVER reach these tables — the
-- client only pushes source = 'user' rows. buyer_user_id / seller_user_id
-- columns exist purely so RLS can check party membership without joins.

create table if not exists public.soko_listings (
  id                  text primary key,
  seller_id           uuid references auth.users (id) on delete set null,
  seller_name         text not null,
  seller_phone        text,
  seller_location     text,
  seller_rating       numeric,
  is_agro_id_verified boolean not null default false,
  category            text not null check (category in ('crops', 'inputs', 'livestock', 'equipment')),
  title_sw            text not null,
  title_en            text not null,
  description_sw      text,
  description_en      text,
  crop_type           text,
  quantity            numeric not null check (quantity >= 0),
  unit_sw             text not null,
  unit_en             text not null,
  price_per_unit      numeric not null check (price_per_unit >= 0),
  min_order_qty       numeric not null default 1,
  location            text,
  harvest_date        date,
  images              jsonb not null default '[]',
  status              text not null default 'active' check (status in ('active', 'sold_out', 'paused')),
  source              text not null default 'user' check (source in ('user', 'sample')),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists soko_listings_status_idx on public.soko_listings (status, created_at desc);
create index if not exists soko_listings_seller_idx on public.soko_listings (seller_id);

create table if not exists public.soko_offers (
  id                    text primary key,
  listing_id            text not null references public.soko_listings (id) on delete cascade,
  listing_title         text not null,
  buyer_id              text,
  buyer_user_id         uuid references auth.users (id) on delete set null,
  buyer_name            text not null,
  buyer_phone           text,
  seller_id             text,
  seller_user_id        uuid references auth.users (id) on delete set null,
  seller_name           text not null,
  offered_price_per_unit numeric not null check (offered_price_per_unit >= 0),
  requested_qty         numeric not null check (requested_qty > 0),
  total_amount          numeric not null check (total_amount >= 0),
  delivery_method       text not null check (delivery_method in ('pickup', 'seller_delivery', 'coop_depot')),
  delivery_location     text not null,
  notes                 text,
  status                text not null default 'pending'
                        check (status in ('pending', 'countered', 'accepted', 'rejected', 'fulfilled', 'cancelled')),
  counter_offer         jsonb,
  contract_id           text,
  fulfillment_id        text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index if not exists soko_offers_listing_idx on public.soko_offers (listing_id);
create index if not exists soko_offers_buyer_idx on public.soko_offers (buyer_user_id);
create index if not exists soko_offers_seller_idx on public.soko_offers (seller_user_id);

create table if not exists public.soko_fulfillments (
  id                text primary key,
  offer_id          text not null,
  listing_id        text not null,
  crop_or_item_name text not null,
  quantity          numeric not null check (quantity > 0),
  unit              text not null,
  buyer_name        text not null,
  buyer_phone       text,
  buyer_user_id     uuid references auth.users (id) on delete set null,
  seller_name       text not null,
  seller_phone      text,
  seller_user_id    uuid references auth.users (id) on delete set null,
  delivery_location text not null,
  total_tsh         numeric not null check (total_tsh >= 0),
  current_step      text not null default 'confirmed'
                    check (current_step in ('confirmed', 'packaging', 'dispatched', 'delivered')),
  step_timestamps   jsonb not null default '{}',
  tracking_notes    text,
  receipt_checksum  text not null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists soko_fulfillments_offer_idx on public.soko_fulfillments (offer_id);

-- RLS
alter table public.soko_listings enable row level security;
alter table public.soko_offers enable row level security;
alter table public.soko_fulfillments enable row level security;

-- Listings: browsable by any authenticated user; writable only by owner.
drop policy if exists "soko_listings: read (authenticated)" on public.soko_listings;
create policy "soko_listings: read (authenticated)" on public.soko_listings
  for select to authenticated using (true);
drop policy if exists "soko_listings: insert own" on public.soko_listings;
create policy "soko_listings: insert own" on public.soko_listings
  for insert to authenticated with check (seller_id = auth.uid() and source = 'user');
drop policy if exists "soko_listings: update own" on public.soko_listings;
create policy "soko_listings: update own" on public.soko_listings
  for update to authenticated using (seller_id = auth.uid());
drop policy if exists "soko_listings: delete own" on public.soko_listings;
create policy "soko_listings: delete own" on public.soko_listings
  for delete to authenticated using (seller_id = auth.uid());

-- Offers: readable and writable by either party only.
drop policy if exists "soko_offers: read parties" on public.soko_offers;
create policy "soko_offers: read parties" on public.soko_offers
  for select to authenticated using (buyer_user_id = auth.uid() or seller_user_id = auth.uid());
drop policy if exists "soko_offers: insert buyer" on public.soko_offers;
create policy "soko_offers: insert buyer" on public.soko_offers
  for insert to authenticated with check (buyer_user_id = auth.uid());
drop policy if exists "soko_offers: update parties" on public.soko_offers;
create policy "soko_offers: update parties" on public.soko_offers
  for update to authenticated using (buyer_user_id = auth.uid() or seller_user_id = auth.uid());

-- Fulfillments: readable and writable by either party only.
drop policy if exists "soko_fulfillments: read parties" on public.soko_fulfillments;
create policy "soko_fulfillments: read parties" on public.soko_fulfillments
  for select to authenticated using (buyer_user_id = auth.uid() or seller_user_id = auth.uid());
drop policy if exists "soko_fulfillments: insert parties" on public.soko_fulfillments;
create policy "soko_fulfillments: insert parties" on public.soko_fulfillments
  for insert to authenticated with check (buyer_user_id = auth.uid() or seller_user_id = auth.uid());
drop policy if exists "soko_fulfillments: update parties" on public.soko_fulfillments;
create policy "soko_fulfillments: update parties" on public.soko_fulfillments
  for update to authenticated using (buyer_user_id = auth.uid() or seller_user_id = auth.uid());
