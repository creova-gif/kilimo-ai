-- Explicit table privileges.
--
-- Earlier migrations relied on Supabase's default privileges, which a fresh or
-- newer project no longer applies: on a clean database service_role could not
-- even SELECT agro_profiles, so every edge function failed. Grant exactly what
-- the existing RLS policies expect, and nothing to anon.

revoke all on table
  public.agro_ledger, public.agro_profiles, public.farmer_profiles,
  public.knowledge_base, public.market_listings, public.offline_sync_logs,
  public.tasks, public.user_notification_preferences, public.user_notifications,
  public.verification_requests, public.agro_ledger_summary
from anon;

grant all on table
  public.agro_ledger, public.agro_profiles, public.farmer_profiles,
  public.knowledge_base, public.market_listings, public.offline_sync_logs,
  public.tasks, public.user_notification_preferences, public.user_notifications,
  public.verification_requests, public.agro_ledger_summary
to service_role;

grant select, insert on public.agro_ledger to authenticated;
grant select on public.agro_ledger_summary to authenticated;
grant select on public.agro_profiles to authenticated;
grant select, insert, update on public.farmer_profiles to authenticated;
grant select, insert, update on public.market_listings to authenticated;
grant select, insert on public.offline_sync_logs to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant select, insert, update on public.user_notification_preferences to authenticated;

-- useNotifications upserts the caller's own preferences row; only select and
-- update policies existed, so the first save was refused.
drop policy if exists "Users can insert their own preferences" on public.user_notification_preferences;
create policy "Users can insert their own preferences" on public.user_notification_preferences
  for insert to authenticated with check (auth.uid() = user_id);
grant select, update, delete on public.user_notifications to authenticated;
grant select on public.verification_requests to authenticated;
