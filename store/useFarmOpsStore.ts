/**
 * Kilimo AI — Farm Operations Store
 *
 * Offline-first local state for the farm knowledge graph
 * (farms → plots → crop cycles → inputs/observations/labor/harvests).
 * Hydrates from Supabase via hydrateFarmOps(); mutations update local
 * state immediately and push to the server in the background so field
 * work never blocks on connectivity.
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  Farm,
  Plot,
  CropCycle,
  InputApplication,
  FieldObservation,
  LaborRecord,
  HarvestRecord,
  EquipmentAsset,
  WeatherSnapshot,
} from '../lib/farm/types';
import type { CycleOutcome, SeasonOutcome } from '../lib/farm/farmSync';
import {
  hydrateFarmOps,
  pushFarm,
  pushPlot,
  pushCropCycle,
  pushInputApplication,
  pushObservation,
  pushLaborRecord,
  pushHarvestRecord,
  pushEquipment,
  type SyncResult,
} from '../lib/farm/farmSync';
import type {
  NewFarm,
  NewPlot,
  NewCropCycle,
  NewInputApplication,
  NewFieldObservation,
  NewLaborRecord,
  NewHarvestRecord,
} from '../lib/farm/types';

const nowIso = () => new Date().toISOString();

interface FarmOpsState {
  farms: Farm[];
  plots: Plot[];
  cropCycles: CropCycle[];
  inputs: InputApplication[];
  observations: FieldObservation[];
  labor: LaborRecord[];
  harvests: HarvestRecord[];
  equipment: EquipmentAsset[];
  weather: WeatherSnapshot[];
  cycleOutcomes: CycleOutcome[];
  seasonOutcomes: SeasonOutcome[];
  hydrated: boolean;
  lastSyncAt: string | null;
  syncError: string | null;

  hydrate: () => Promise<void>;
  addFarm: (input: NewFarm) => Farm;
  addPlot: (input: NewPlot) => Plot;
  addCropCycle: (input: NewCropCycle) => CropCycle;
  addInput: (input: NewInputApplication) => InputApplication;
  addObservation: (input: NewFieldObservation) => FieldObservation;
  addLabor: (input: NewLaborRecord) => LaborRecord;
  addHarvest: (input: NewHarvestRecord) => HarvestRecord;
  addEquipment: (input: {
    name: string;
    kind: EquipmentAsset['kind'];
    serial_number?: string | null;
    notes?: string | null;
  }) => EquipmentAsset;
  updateCropCycleStatus: (id: string, status: CropCycle['status']) => void;
  /** Tests / account switching. */
  reset: () => void;
}

const emptyState = {
  farms: [] as Farm[],
  plots: [] as Plot[],
  cropCycles: [] as CropCycle[],
  inputs: [] as InputApplication[],
  observations: [] as FieldObservation[],
  labor: [] as LaborRecord[],
  harvests: [] as HarvestRecord[],
  equipment: [] as EquipmentAsset[],
  weather: [] as WeatherSnapshot[],
  cycleOutcomes: [] as CycleOutcome[],
  seasonOutcomes: [] as SeasonOutcome[],
};

/** Local placeholder owner until the server row returns the real id. */
const LOCAL_OWNER = 'local';

export const useFarmOpsStore = create<FarmOpsState>()(
  persist(
    (set, get) => ({
      ...emptyState,
      hydrated: false,
      lastSyncAt: null,
      syncError: null,

      hydrate: async () => {
        const bundle = await hydrateFarmOps();
        if (!bundle) {
          set({ hydrated: true, syncError: 'offline_or_unauthed' });
          return;
        }
        set({ ...bundle, hydrated: true, lastSyncAt: nowIso(), syncError: null });
      },

      addFarm: (input) => {
        const farm: Farm = {
          id: crypto.randomUUID(),
          owner_id: LOCAL_OWNER,
          country: input.country ?? 'KE',
          created_at: nowIso(),
          updated_at: nowIso(),
          ...input,
        } as Farm;
        set((s) => ({ farms: [farm, ...s.farms] }));
        void pushFarm({ ...farm }).then((r: SyncResult) => {
          if (!r.ok) set({ syncError: r.error ?? 'push_failed' });
        });
        return farm;
      },

      addPlot: (input) => {
        const plot: Plot = {
          id: crypto.randomUUID(),
          owner_id: LOCAL_OWNER,
          created_at: nowIso(),
          updated_at: nowIso(),
          ...input,
        } as Plot;
        set((s) => ({ plots: [plot, ...s.plots] }));
        void pushPlot({ ...plot }).then((r: SyncResult) => {
          if (!r.ok) set({ syncError: r.error ?? 'push_failed' });
        });
        return plot;
      },

      addCropCycle: (input) => {
        const cycle: CropCycle = {
          id: crypto.randomUUID(),
          owner_id: LOCAL_OWNER,
          created_at: nowIso(),
          updated_at: nowIso(),
          ...input,
        } as CropCycle;
        set((s) => ({ cropCycles: [cycle, ...s.cropCycles] }));
        void pushCropCycle({ ...cycle }).then((r: SyncResult) => {
          if (!r.ok) set({ syncError: r.error ?? 'push_failed' });
        });
        return cycle;
      },

      addInput: (input) => {
        const row: InputApplication = {
          id: crypto.randomUUID(),
          owner_id: LOCAL_OWNER,
          created_at: nowIso(),
          ...input,
        } as InputApplication;
        set((s) => ({ inputs: [row, ...s.inputs] }));
        void pushInputApplication({ ...row }).then((r: SyncResult) => {
          if (!r.ok) set({ syncError: r.error ?? 'push_failed' });
        });
        return row;
      },

      addObservation: (input) => {
        const row: FieldObservation = {
          id: crypto.randomUUID(),
          owner_id: LOCAL_OWNER,
          created_at: nowIso(),
          ...input,
        } as FieldObservation;
        set((s) => ({ observations: [row, ...s.observations] }));
        void pushObservation({ ...row }).then((r: SyncResult) => {
          if (!r.ok) set({ syncError: r.error ?? 'push_failed' });
        });
        return row;
      },

      addLabor: (input) => {
        const row: LaborRecord = {
          id: crypto.randomUUID(),
          owner_id: LOCAL_OWNER,
          created_at: nowIso(),
          ...input,
        } as LaborRecord;
        set((s) => ({ labor: [row, ...s.labor] }));
        void pushLaborRecord({ ...row }).then((r: SyncResult) => {
          if (!r.ok) set({ syncError: r.error ?? 'push_failed' });
        });
        return row;
      },

      addHarvest: (input) => {
        const row: HarvestRecord = {
          id: crypto.randomUUID(),
          owner_id: LOCAL_OWNER,
          created_at: nowIso(),
          ...input,
        } as HarvestRecord;
        set((s) => ({ harvests: [row, ...s.harvests] }));
        // Closing the loop: mark the cycle harvested.
        const cycle = get().cropCycles.find((c) => c.id === input.crop_cycle_id);
        if (cycle && cycle.status !== 'harvested') {
          get().updateCropCycleStatus(input.crop_cycle_id, 'harvested');
        }
        void pushHarvestRecord({ ...row }).then((r: SyncResult) => {
          if (!r.ok) set({ syncError: r.error ?? 'push_failed' });
        });
        return row;
      },

      addEquipment: (input) => {
        const row: EquipmentAsset = {
          id: crypto.randomUUID(),
          owner_id: LOCAL_OWNER,
          status: 'active',
          created_at: nowIso(),
          updated_at: nowIso(),
          ...input,
        } as EquipmentAsset;
        set((s) => ({ equipment: [row, ...s.equipment] }));
        void pushEquipment({ ...row }).then((r: SyncResult) => {
          if (!r.ok) set({ syncError: r.error ?? 'push_failed' });
        });
        return row;
      },

      updateCropCycleStatus: (id, status) => {
        set((s) => ({
          cropCycles: s.cropCycles.map((c) =>
            c.id === id ? { ...c, status, updated_at: nowIso() } : c
          ),
        }));
      },

      reset: () => set({ ...emptyState, hydrated: false, lastSyncAt: null, syncError: null }),
    }),
    {
      name: 'kilimo-farm-ops',
      storage: createJSONStorage(() => AsyncStorage),
      // Don't persist transient sync flags; entities only.
      partialize: (s) => ({
        farms: s.farms,
        plots: s.plots,
        cropCycles: s.cropCycles,
        inputs: s.inputs,
        observations: s.observations,
        labor: s.labor,
        harvests: s.harvests,
        equipment: s.equipment,
        weather: s.weather,
        cycleOutcomes: s.cycleOutcomes,
        seasonOutcomes: s.seasonOutcomes,
      }),
    }
  )
);
