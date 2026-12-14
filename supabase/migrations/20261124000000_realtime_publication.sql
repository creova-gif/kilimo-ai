-- Kilimo AI — realtime publication for subscribed tables.
--
-- hooks/useNotifications.ts and hooks/useMarketIntelligence.ts subscribe to
-- postgres_changes on user_notifications and market_listings. For those
-- events to reach the client the tables must be in the supabase_realtime
-- publication — previously implicit dashboard state, now declarative.
-- Guarded so it no-ops wherever the tables were already added by hand.

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'user_notifications'
  ) then
    alter publication supabase_realtime add table public.user_notifications;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'market_listings'
  ) then
    alter publication supabase_realtime add table public.market_listings;
  end if;
end $$;
