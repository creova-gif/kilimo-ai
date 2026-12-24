import NetInfo from '@react-native-community/netinfo';
import { useKilimoStore } from '../store/useKilimoStore';
import { supabase } from './supabase';
import { listingToDbRow } from '../hooks/useMarketIntelligence';
import { diagnoseCropPhoto, aiConfigured } from './ai';
import { ResilientSyncWorker, SyncQueueItem as _SyncQueueItem } from './offline/syncWorker';
import { syncEnterpriseDelivery, hydrateEnterpriseDeliveries } from './enterprise/deliverySync';
import { processSokoSyncItem, hydrateSoko } from './soko/sync';
import { pushCoopMember, hydrateCoopMembers } from './enterprise/memberSync';
import { pushEudrLot, hydrateEudrLots } from './enterprise/lotSync';
import { processApprovalSyncItem, hydrateApprovals } from './enterprise/approvals';
import { sendSms } from './sms';
import { useEnterpriseStore } from '../store/useEnterpriseStore';

export const globalSyncWorker = new ResilientSyncWorker();

// Register production sync handlers on global resilient worker
globalSyncWorker.registerHandler('enterprise_delivery', async (item) => {
  const payload = item.payload as { deliveryId: string };
  const res = await syncEnterpriseDelivery(payload.deliveryId);
  if (!res.ok) {
    // Real failure (unresolved org, RLS, network) — throw so the resilient
    // worker retries instead of silently marking synced.
    throw new Error(`enterprise_delivery sync failed: ${res.error}`);
  }
  return { success: true };
});

export function initializeOfflineManager() {
  if (__DEV__) console.info('[OfflineManager] Initializing network listener...');

  // Seed current connectivity — the store default is optimistic `true` —
  // and drain anything already queued if we came up online.
  void NetInfo.fetch().then((state) => {
    const isOnline = !!state.isConnected && !!state.isInternetReachable;
    const store = useKilimoStore.getState();
    if (store.isOnline !== isOnline) {
      store.setOnlineStatus(isOnline);
      store.setOffline(!isOnline);
    }
    if (isOnline && store.syncQueue.length > 0) void processSyncQueue();
  });

  const unsubscribe = NetInfo.addEventListener((state) => {
    const isOnline = !!state.isConnected && !!state.isInternetReachable;
    const store = useKilimoStore.getState();

    // Only trigger status change if different
    if (store.isOnline !== isOnline) {
      if (__DEV__)
        console.info(`[OfflineManager] Network status changed: ${isOnline ? 'ONLINE' : 'OFFLINE'}`);
      store.setOnlineStatus(isOnline);
      // We also update isOffline for backward compatibility with the existing property
      store.setOffline(!isOnline);

      // If we just came online, attempt to sync the queue
      if (isOnline && store.syncQueue.length > 0) {
        processSyncQueue();
      }

      // Re-hydrate server state on reconnect so work recorded by other
      // clerks/buyers since this device last synced becomes visible.
      // Skipped entirely for users with no server-backed org (pure
      // farmer accounts) to avoid pointless RLS-empty queries.
      if (isOnline) {
        const hasServerOrg = useEnterpriseStore
          .getState()
          .organizations.some((o) => o.source === 'server');
        void (async () => {
          // CropStall self-guards on auth — farmers may have no ERP org.
          await hydrateSoko().catch(() => {});
          if (hasServerOrg) {
            // Independent hydrations (each merges only its own collection)
            // run in parallel — faster reconnect recovery on 2G/3G.
            await Promise.all([
              hydrateCoopMembers().catch(() => {}),
              hydrateEnterpriseDeliveries().catch(() => {}),
              hydrateEudrLots().catch(() => {}),
              hydrateApprovals().catch(() => {}),
            ]);
          }
        })();
      }
    }
  });

  return unsubscribe;
}

// Coalescing guard: processSyncQueue is invoked both by the NetInfo reconnect
// listener and by manual "sync now" buttons (profile, offline-queue). Without
// it two overlapping runs could process the same queue item twice — and
// market_order / task_complete inserts have no idempotency key, so a double
// run produces duplicate rows. Concurrent callers share the in-flight run.
let syncQueueInFlight: Promise<void> | null = null;

export function processSyncQueue(): Promise<void> {
  if (syncQueueInFlight) return syncQueueInFlight;
  syncQueueInFlight = runSyncQueue().finally(() => {
    syncQueueInFlight = null;
  });
  return syncQueueInFlight;
}

// Retry policy for the legacy syncQueue: an item that keeps failing
// (RLS denied, auth error, schema drift) used to retry on every single
// sync trigger — burning metered data on 2G with no ceiling and no way
// for the user to ever learn a listing is stuck. Now: exponential
// backoff between attempts, and one notification once an item crosses
// the failure threshold. Items are never dropped — a farmer's queued
// market listing is not data we silently discard.
const SYNC_RETRY_BASE_MS = 30_000;
const SYNC_RETRY_MAX_MS = 30 * 60_000;
const SYNC_FAILURE_NOTIFY_THRESHOLD = 5;

function syncRetryDelayMs(retries: number): number {
  return Math.min(SYNC_RETRY_BASE_MS * 2 ** Math.min(retries, 10), SYNC_RETRY_MAX_MS);
}

async function runSyncQueue(): Promise<void> {
  const store = useKilimoStore.getState();
  if (store.syncQueue.length === 0 || !store.isOnline) return;

  if (__DEV__)
    console.info(`[OfflineManager] Processing sync queue (${store.syncQueue.length} items)...`);

  for (const item of store.syncQueue) {
    // Backoff gate: an item that failed recently waits out its delay —
    // fresh items (no lastAttemptAt) are always due.
    const lastAttempt = item.lastAttemptAt ? Date.parse(item.lastAttemptAt) : 0;
    if (Date.now() - lastAttempt < syncRetryDelayMs(item.retries)) continue;

    try {
      if (__DEV__) console.info(`[OfflineManager] Syncing item: ${item.type} [${item.id}]`);

      if (item.type === 'market_order') {
        // Real sync: market_order queue items back a farmer's crop listing
        // (createListing() in hooks/useMarketIntelligence.ts queues here when
        // offline).
        if (!supabase) throw new Error('Supabase not configured');
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) throw new Error('Not authenticated');
        const row = listingToDbRow(item.payload as Parameters<typeof listingToDbRow>[0], user.id);
        const { error } = await supabase.from('market_listings').insert(row);
        if (error) throw error;
      } else if (item.type === 'task_complete') {
        // Real sync: hooks/useTasks.ts queues here for BOTH task creation
        // and task completion done while offline, reusing this one type
        // literal — distinguish by payload shape. Previously this branch
        // only simulated a network call and then dequeued the item as if
        // it had synced: a task created or completed offline was silently
        // discarded the moment connectivity returned, with the UI showing
        // a success checkmark the whole time.
        if (!supabase) throw new Error('Supabase not configured');
        const payload = item.payload;
        if (payload && typeof payload.taskId === 'string') {
          // Completion: { taskId, completedAt, userId }
          const { error } = await supabase
            .from('tasks')
            .update({ status: 'done', completed_at: payload.completedAt })
            .eq('id', payload.taskId);
          if (error) throw error;
        } else {
          // Creation: full Task object (mirrors useTasks.ts's createTask)
          const { error } = await supabase.from('tasks').insert({
            title: payload.title,
            title_sw: payload.titleSw,
            category: payload.category,
            priority: payload.priority,
            status: payload.status,
            due_date: payload.dueDate,
            xp_reward: payload.xpReward,
            farm_block: payload.farmBlock,
            coop_id: payload.coopId,
            synced_offline: true,
            assigned_role: payload.assignedRole,
          });
          if (error) throw error;
        }
      } else if (item.type === 'scan_result') {
        // Real sync: app/scan.tsx queues here when diagnoseCropPhoto() fails
        // with a network error mid-scan — the photo was already captured and
        // base64-encoded, so re-run the same real vision call now that
        // connectivity is back, instead of discarding it.
        if (!aiConfigured()) throw new Error('AI backend not configured');
        const payload = item.payload as {
          base64: string;
          mimeType: string;
          language: 'sw' | 'en';
        };
        const diagnosis = await diagnoseCropPhoto(payload.base64, { mimeType: payload.mimeType });
        const sw = payload.language === 'sw';
        const disease =
          diagnosis.disease ?? (sw ? 'Tatizo halijatambulika' : 'Issue not identified');

        // Persisted so the farmer can find the answer later, not just in a
        // transient notification (components/diseaseModal.tsx already uses
        // this same log for its own diagnoses).
        useKilimoStore.getState().addCropHealthLog({
          id: `log_${Date.now()}`,
          source: 'queued_scan',
          crop: diagnosis.crop,
          disease,
          severity: diagnosis.severity,
          confidence: diagnosis.confidence,
          actions: diagnosis.actions,
          date: new Date().toLocaleDateString(),
        });

        store.addNotification({
          title: sw ? `Uchunguzi wa Picha Umekamilika` : `Photo Diagnosis Ready`,
          body: sw
            ? `Picha uliyopiga ukiwa nje ya mtandao imechunguzwa: ${disease}.`
            : `Your offline photo scan has been analyzed: ${disease}.`,
          type: diagnosis.severity === 'critical' ? 'warning' : 'info',
        });

        // A diagnosis has toolAccess: none. Persist the user-requested result
        // and surface it in-app, but do not create work or contact anyone.
      } else if (item.type === 'enterprise_delivery') {
        // Real sync: Offline physical intake tickets recorded at wet mills / collection centers.
        // Writes to public.enterprise_deliveries via lib/enterprise/deliverySync.ts
        // (slug org ids resolved to UUIDs; client_id gives idempotent retries).
        const payload = item.payload as { deliveryId: string };
        const res = await syncEnterpriseDelivery(payload.deliveryId);
        if (!res.ok) throw new Error(`enterprise_delivery sync failed: ${res.error}`);
      } else if (item.type === 'coop_member') {
        // Real sync: grower registry entries whose push failed retry here.
        // pushCoopMember returns false on real failure (and dedupes its own
        // re-enqueue while this item is still queued).
        const payload = item.payload as { memberNumber: string };
        const ok = await pushCoopMember(payload.memberNumber);
        if (!ok) throw new Error(`coop_member sync failed: ${payload.memberNumber}`);
      } else if (item.type === 'eudr_lot') {
        // Real sync: EUDR lots whose push failed retry here on reconnect.
        const payload = item.payload as { lotNumber: string };
        const ok = await pushEudrLot(payload.lotNumber);
        if (!ok) throw new Error(`eudr_lot sync failed: ${payload.lotNumber}`);
      } else if (item.type === 'approval') {
        // Real sync: approval requests whose push failed retry here.
        const payload = item.payload as { approvalId: string };
        await processApprovalSyncItem(payload);
      } else if (item.type === 'soko_sync') {
        // Real sync: marketplace listings/offers/fulfillments whose push
        // failed (offline, RLS, transient error) retry here on reconnect.
        // processSokoSyncItem throws on failure so the item stays queued.
        const payload = item.payload as { entity: 'listing' | 'offer' | 'fulfillment'; id: string };
        await processSokoSyncItem(payload);
      } else if (item.type === 'intake_receipt_notification') {
        const payload = item.payload as {
          normalizedPhone?: string;
          messageBody?: string;
          ticketNumber?: string;
          receiptChecksum?: string;
        };
        if (payload?.normalizedPhone && payload?.messageBody) {
          await sendSms({
            to: payload.normalizedPhone,
            body: payload.messageBody,
            event: 'payment_received',
            meta: {
              ticketNumber: payload.ticketNumber,
              receiptChecksum: payload.receiptChecksum,
            },
          }).catch(() => {});
        }
      } else {
        // irrigation_log / voice_note: no code path in this app currently
        // enqueues these types (grep confirms zero producers), so this is
        // unreachable today. Left as a simulated no-op rather than guessing
        // at a schema for data nothing yet generates; wire a real backend
        // call here if/when a producer for these types ships.
        await new Promise((resolve) => setTimeout(resolve, 800));
      }

      // Successfully synced! Remove from queue.
      store.dequeueAction(item.id);
      store.removeFromSyncQueue(item.id); // for safety
    } catch (err) {
      console.warn(`[OfflineManager] Failed to sync item ${item.id}`, err);
      // Record the attempt so the backoff gate spaces out retries; the
      // item stays queued (no data loss).
      const updated = store.markSyncAttempt(item.id);
      if (updated && updated.retries >= SYNC_FAILURE_NOTIFY_THRESHOLD && !updated.failureNotified) {
        store.addNotification({
          title: 'Data is still waiting to sync',
          body: 'A saved item has failed to sync several times. We will keep retrying automatically when the network improves.',
          type: 'warning',
        });
        store.flagSyncFailureNotified(item.id);
      }
    }
  }

  store.setLastSyncedAt(new Date().toISOString());
  if (__DEV__) console.info('[OfflineManager] Sync queue processing complete.');
}
