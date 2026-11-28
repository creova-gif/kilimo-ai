-- KILIMO AI — Beta invite codes + org provisioning support.
--
-- beta_invites holds single-use (or limited-use) codes that redeem into an
-- organization_memberships row. All access goes through edge functions
-- (redeem-invite for users, beta-admin for operators) using the service
-- role — clients get NO direct table access, so a leaked anon key cannot
-- enumerate, guess, or mint memberships.
--
-- Codes are human-typeable (KIL-XXXXXXXX) because beta clerks will receive
-- them over WhatsApp/SMS and type them on a phone.

create table if not exists public.beta_invites (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  role            text not null check (role in ('clerk', 'treasurer', 'exporter_staff', 'board_member', 'admin')),
  max_uses        integer not null default 1 check (max_uses >= 1),
  uses            integer not null default 0 check (uses >= 0),
  expires_at      timestamptz,
  created_by      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  check (uses <= max_uses)
);

create index if not exists beta_invites_org_idx on public.beta_invites (organization_id);

alter table public.beta_invites enable row level security;

-- Intentionally zero policies: only the service role (edge functions) may
-- read or write invite rows. Adding a client policy here would let any
-- authenticated user enumerate valid codes.
