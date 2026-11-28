-- KILIMO AI — unified approvals inbox.
--
-- One queue for every decision a co-op must make: input advances, payout
-- batches, EUDR lot sign-offs, contract escalations, member exceptions.
-- Replaces scattered per-module approval state so clerks and admins see a
-- single role-filtered "Needs you" list on both mobile and web.
--
-- Approvals are permission-checked at write time via the same org-role
-- model as co_op_members. Decisions are immutable once resolved — a new
-- approval row is created if the matter re-opens.

create table if not exists public.approvals (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations (id) on delete cascade,
  kind                text not null
                      check (kind in (
                        'input_advance', 'payout_batch', 'eudr_lot_review',
                        'contract_escalation', 'member_exception', 'other'
                      )),
  title               text not null,
  summary             text,
  -- Points at the underlying record (delivery, lot, contract…) without a
  -- hard FK so heterogeneous kinds can share the queue.
  subject_type        text,
  subject_id          text,
  -- Structured context for the decision (e.g. EUDR audit status +
  -- checksum for eudr_lot_review). Kept server-side so approvers see
  -- exactly what they are signing off on.
  payload             jsonb,
  -- Client-generated dedupe key: local approvals carry their device id here
  -- so offline retries and re-pushes upsert instead of duplicating, and
  -- hydration can match server rows back to local ones.
  client_ref          text,
  requested_by        uuid references auth.users (id) on delete set null,
  required_role       text not null default 'admin'
                      check (required_role in ('clerk', 'treasurer', 'admin')),
  status              text not null default 'pending'
                      check (status in ('pending', 'approved', 'declined', 'cancelled')),
  decided_by          uuid references auth.users (id) on delete set null,
  decided_at          timestamptz,
  decision_note       text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create unique index if not exists approvals_org_client_ref_key
  on public.approvals (organization_id, client_ref)
  where client_ref is not null;

create index if not exists approvals_org_status_idx
  on public.approvals (organization_id, status, required_role);

alter table public.approvals enable row level security;

-- Org staff can see approvals addressed to their role or below.
drop policy if exists "approvals: read org staff" on public.approvals;
create policy "approvals: read org staff" on public.approvals
  for select using (
    exists (
      select 1 from public.organization_memberships m
      where m.organization_id = approvals.organization_id
        and m.user_id = auth.uid()
        and m.is_active = true
        and (
          approvals.required_role = 'clerk'
          or (approvals.required_role = 'treasurer' and m.role in ('treasurer', 'admin'))
          or (approvals.required_role = 'admin' and m.role = 'admin')
        )
    )
  );

-- Any active staff member can raise an approval request.
drop policy if exists "approvals: insert org staff" on public.approvals;
create policy "approvals: insert org staff" on public.approvals
  for insert with check (
    exists (
      select 1 from public.organization_memberships m
      where m.organization_id = approvals.organization_id
        and m.user_id = auth.uid()
        and m.is_active = true
    )
  );

-- Only a member whose role satisfies required_role can decide.
drop policy if exists "approvals: decide authorized role" on public.approvals;
create policy "approvals: decide authorized role" on public.approvals
  for update using (
    exists (
      select 1 from public.organization_memberships m
      where m.organization_id = approvals.organization_id
        and m.user_id = auth.uid()
        and m.is_active = true
        and (
          approvals.required_role = 'clerk'
          or (approvals.required_role = 'treasurer' and m.role in ('treasurer', 'admin'))
          or (approvals.required_role = 'admin' and m.role = 'admin')
        )
    )
  );
