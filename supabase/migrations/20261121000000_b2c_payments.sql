-- Kilimo AI — B2C mobile money payout records (PawaPay-backed)
--
-- Persists payout lifecycle server-side so status survives reinstalls and
-- is auditable. The client never talks to PawaPay directly — the
-- mobile-money-payout edge function holds the API token and writes here.
--
-- RLS: organization members can read their org's payouts; writes happen
-- only via the service-role edge function (no insert/update policies for
-- authenticated users).

create table if not exists public.b2c_payments (
  id                uuid primary key default gen_random_uuid(),
  payment_id        text not null unique,          -- client-generated idempotency key
  organization_id   uuid references public.organizations (id) on delete set null,
  coop_id           text not null,                  -- legacy coop identifier used by gateway
  delivery_id       text,
  recipient_msisdn  text not null,                  -- E.164 digits, no '+'
  recipient_name    text,
  member_number     text,
  amount            numeric(14,2) not null check (amount > 0),
  currency          text not null check (currency in ('KES','TZS','UGX','GHS','NGN','USD','RWF','MWK','ZMW','XOF','XAF')),
  provider          text not null,                  -- internal MobileMoneyProvider or 'SIMULATED'
  pawapay_provider  text,                           -- PawaPay provider code, e.g. VODACOM_TZA
  pawapay_payout_id uuid,                           -- PawaPay payoutId (also our idempotency key upstream)
  status            text not null default 'QUEUED' check (status in
                      ('QUEUED','DISPATCHED','PROCESSING','SETTLED','COMPLETED','FAILED','REVERSED')),
  fee_amount        numeric(14,2) not null default 0,
  failure_reason    text,
  metadata          jsonb not null default '{}'::jsonb,
  queued_at         timestamptz not null default now(),
  dispatched_at     timestamptz,
  settled_at        timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists b2c_payments_org_idx on public.b2c_payments (organization_id, created_at desc);
create index if not exists b2c_payments_status_idx on public.b2c_payments (status) where status in ('QUEUED','DISPATCHED','PROCESSING');
create unique index if not exists b2c_payments_pawapay_idx on public.b2c_payments (pawapay_payout_id) where pawapay_payout_id is not null;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists b2c_payments_updated_at on public.b2c_payments;
create trigger b2c_payments_updated_at
  before update on public.b2c_payments
  for each row execute function public.set_updated_at();

alter table public.b2c_payments enable row level security;

-- Org members (treasurer/admin/clerk) can read payouts for their org.
-- Coop-scoped fallback: rows without organization_id are readable only by
-- service role until org tenancy is wired into the payout flow.
create policy b2c_payments_select_org_member on public.b2c_payments
  for select to authenticated
  using (
    organization_id is not null and exists (
      select 1 from public.organization_memberships m
      where m.organization_id = b2c_payments.organization_id
        and m.user_id = auth.uid()
        and m.is_active = true
    )
  );

-- No insert/update/delete policies for authenticated: all writes go
-- through the edge function with the service role.

grant select on public.b2c_payments to authenticated;
grant all on public.b2c_payments to service_role;
