/**
 * Farm-ops store — offline-first behavior: local writes land instantly,
 * pushes fail closed (supabase_not_configured / not_authenticated) and
 * record syncError without losing data.
 */
// AsyncStorage is touched at module load (persist middleware); use the bundled mock.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import { useFarmOpsStore } from '../store/useFarmOpsStore';

jest.mock('../lib/farm/farmSync', () => ({
  hydrateFarmOps: jest.fn(async () => null),
  pushFarm: jest.fn(async () => ({ ok: false, error: 'not_authenticated' })),
  pushPlot: jest.fn(async () => ({ ok: false, error: 'not_authenticated' })),
  pushCropCycle: jest.fn(async () => ({ ok: false, error: 'not_authenticated' })),
  pushInputApplication: jest.fn(async () => ({ ok: false, error: 'not_authenticated' })),
  pushObservation: jest.fn(async () => ({ ok: false, error: 'not_authenticated' })),
  pushLaborRecord: jest.fn(async () => ({ ok: false, error: 'not_authenticated' })),
  pushHarvestRecord: jest.fn(async () => ({ ok: false, error: 'not_authenticated' })),
  pushEquipment: jest.fn(async () => ({ ok: false, error: 'not_authenticated' })),
}));

beforeEach(() => {
  useFarmOpsStore.getState().reset();
});

describe('useFarmOpsStore', () => {
  it('adds a farm locally even when the backend is unreachable', () => {
    const farm = useFarmOpsStore.getState().addFarm({
      name: 'Kiamaina Farm',
      region: 'Nyeri',
      country: 'KE',
    });
    expect(farm.id).toBeTruthy();
    expect(useFarmOpsStore.getState().farms).toHaveLength(1);
  });

  it('chains plot -> crop cycle -> harvest and closes the seasonal loop', () => {
    const s = useFarmOpsStore.getState();
    const farm = s.addFarm({ name: 'F', country: 'KE' });
    const plot = useFarmOpsStore
      .getState()
      .addPlot({ farm_id: farm.id, name: 'Upper field', area_ha: 1.2 });
    const cycle = useFarmOpsStore.getState().addCropCycle({
      plot_id: plot.id,
      crop: 'Maize',
      season_label: '2026 Long Rains',
      status: 'growing',
    });

    useFarmOpsStore.getState().addHarvest({
      crop_cycle_id: cycle.id,
      harvested_at: '2026-08-14',
      yield_kg: 2400,
    });

    const state = useFarmOpsStore.getState();
    expect(state.harvests).toHaveLength(1);
    expect(state.cropCycles.find((c) => c.id === cycle.id)?.status).toBe('harvested');
  });

  it('records syncError on failed push but keeps local data', async () => {
    useFarmOpsStore.getState().addFarm({ name: 'X', country: 'KE' });
    await new Promise((r) => setTimeout(r, 0));
    expect(useFarmOpsStore.getState().farms).toHaveLength(1);
    expect(useFarmOpsStore.getState().syncError).toBe('not_authenticated');
  });

  it('hydrate with no backend marks hydrated without wiping local data', async () => {
    useFarmOpsStore.getState().addFarm({ name: 'Keep', country: 'KE' });
    await useFarmOpsStore.getState().hydrate();
    const s = useFarmOpsStore.getState();
    expect(s.hydrated).toBe(true);
    expect(s.farms).toHaveLength(1);
    expect(s.syncError).toBe('offline_or_unauthed');
  });
});
