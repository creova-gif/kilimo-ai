-- KILIMO AI — regional model validation for the knowledge base.
--
-- knowledge_base already had region/country; this adds crop targeting
-- and an explicit validation lifecycle so agronomy answers can be
-- regionally scoped and expert-signed rather than generic.
--
-- Validation itself is gated: knowledge_validation approvals carry the
-- sign-off request; the actual column update is applied server-side
-- (service role) once an approver signs — clients cannot self-validate.
--
-- All DDL idempotent.

alter table public.knowledge_base
  add column if not exists crop text,
  add column if not exists validation_status text not null default 'unverified'
    check (validation_status in ('unverified','expert_reviewed','validated','deprecated')),
  add column if not exists validated_by uuid references auth.users(id) on delete set null,
  add column if not exists validated_at timestamptz,
  add column if not exists validator_note text,
  add column if not exists source text,
  add column if not exists version integer not null default 1;

create index if not exists knowledge_base_region_idx on public.knowledge_base(region);
create index if not exists knowledge_base_crop_idx on public.knowledge_base(crop);
create index if not exists knowledge_base_validation_idx on public.knowledge_base(validation_status);

-- match_knowledge v2: optional region/crop filters. Matching rows rank
-- first; non-matching rows still return (regional gaps shouldn't blank
-- the assistant) but below regionally-validated content. New return
-- columns expose provenance so callers can label answers honestly.
drop function if exists public.match_knowledge(extensions.vector, float, int);

create function public.match_knowledge(
  query_embedding extensions.vector(1536),
  match_threshold float,
  match_count int,
  match_region text default null,
  match_crop text default null
)
returns table (
  id uuid,
  title text,
  content text,
  category text,
  region text,
  country text,
  crop text,
  validation_status text,
  similarity float
)
language sql stable
set search_path = public, extensions
as $$
  select
    kb.id,
    kb.title,
    kb.content,
    kb.category,
    kb.region,
    kb.country,
    kb.crop,
    kb.validation_status,
    1 - (kb.embedding <=> query_embedding) as similarity
  from knowledge_base kb
  where kb.embedding is not null
    and kb.validation_status <> 'deprecated'
    and 1 - (kb.embedding <=> query_embedding) > match_threshold
  order by
    -- Region/crop matches rank first when filters are supplied.
    case
      when match_region is not null and (kb.region = match_region or kb.region is null)
        and (match_crop is null or kb.crop = match_crop or kb.crop is null)
      then 0 else 1
    end,
    kb.embedding <=> query_embedding
  limit match_count;
$$;

-- Allow knowledge_validation sign-off requests in the approvals queue.
alter table public.approvals drop constraint if exists approvals_kind_check;
alter table public.approvals add constraint approvals_kind_check check (kind in (
  'input_advance', 'payout_batch', 'eudr_lot_review',
  'contract_escalation', 'member_exception', 'knowledge_validation', 'other'
));

-- Clients may not self-validate: revoke direct UPDATE of validation
-- columns from authenticated. Inserts/reads keep existing policies;
-- service role bypasses RLS for the post-approval write.
revoke update (validation_status, validated_by, validated_at, validator_note, version)
  on public.knowledge_base from authenticated;
