-- KILIMO AI — outcome metrics over the farm knowledge graph.
--
-- Real aggregates only: everything here is computed from rows the
-- farmer/org actually recorded. No regional benchmarks, no yield
-- predictions, no invented baselines — the brief's "measurable
-- agricultural outcomes" starts with honest arithmetic on real data.
--
-- security_invoker: RLS on the underlying tables applies to whoever
-- queries the view — owners see only their own rows.

-- Per crop cycle: yield, area, input/labor cost, cost per kg, observations.
create or replace view public.crop_cycle_outcomes
with (security_invoker = true) as
select
  cc.id as crop_cycle_id,
  cc.owner_id,
  cc.crop,
  cc.variety,
  cc.season_label,
  cc.status,
  cc.planting_date,
  cc.plot_id,
  p.farm_id,
  p.name as plot_name,
  p.area_ha,
  coalesce(h.yield_kg, 0) as yield_kg,
  case when p.area_ha > 0 then round(coalesce(h.yield_kg, 0) / p.area_ha, 2) end as yield_kg_per_ha,
  coalesce(inp.input_cost, 0) as input_cost,
  coalesce(inp.input_qty, 0) as input_qty,
  case when coalesce(h.yield_kg, 0) > 0
       then round(coalesce(inp.input_cost, 0) / h.yield_kg, 2) end as input_cost_per_kg,
  coalesce(labor.labor_cost, 0) as labor_cost,
  coalesce(labor.labor_hours, 0) as labor_hours,
  coalesce(obs.obs_count, 0) as observation_count,
  coalesce(obs.severity_max, 0) as max_severity,
  coalesce(h.harvest_count, 0) as harvest_count,
  h.last_harvest_at
from public.crop_cycles cc
join public.plots p on p.id = cc.plot_id
left join lateral (
  select sum(yield_kg) as yield_kg,
         count(*) as harvest_count,
         max(harvested_at) as last_harvest_at
  from public.harvest_records hr where hr.crop_cycle_id = cc.id
) h on true
left join lateral (
  select sum(cost) as input_cost,
         sum(quantity) as input_qty
  from public.input_applications ia where ia.crop_cycle_id = cc.id
) inp on true
left join lateral (
  select sum(cost) as labor_cost,
         sum(hours) as labor_hours
  from public.labor_records lr where lr.crop_cycle_id = cc.id
) labor on true
left join lateral (
  select count(*) as obs_count,
         max(severity) as severity_max
  from public.field_observations fo where fo.crop_cycle_id = cc.id
) obs on true;

-- Per farm per season: aggregated outcomes across plots/cycles.
create or replace view public.farm_season_outcomes
with (security_invoker = true) as
select
  f.id as farm_id,
  f.owner_id,
  f.name as farm_name,
  f.region,
  coalesce(c.season_label, 'Unlabeled') as season_label,
  count(distinct c.crop_cycle_id) as cycles,
  count(distinct c.crop) as crops,
  sum(c.yield_kg) as total_yield_kg,
  sum(c.area_ha) as total_area_ha,
  case when sum(c.area_ha) > 0
       then round(sum(c.yield_kg) / sum(c.area_ha), 2) end as yield_kg_per_ha,
  sum(c.input_cost) as total_input_cost,
  sum(c.labor_cost) as total_labor_cost,
  sum(c.observation_count) as total_observations,
  max(c.max_severity) as max_severity
from public.farms f
join public.plots p on p.farm_id = f.id
join public.crop_cycle_outcomes c on c.plot_id = p.id
group by f.id, f.owner_id, f.name, f.region, c.season_label;

-- Grant select to authenticated; security_invoker keeps RLS enforced.
grant select on public.crop_cycle_outcomes to authenticated;
grant select on public.farm_season_outcomes to authenticated;
