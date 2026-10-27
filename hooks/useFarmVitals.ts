/**
 * Kilimo AI — Farm Vitals Hook
 *
 * Exposes the vitals held in the global store. No sensor source is connected
 * yet, so nothing is generated here: the previous random simulator produced
 * invented readings and fake irrigation alerts in real mode. Demo mode keeps
 * its fixed, labelled sample vitals (see buildDemoVitals).
 *
 * When a real source exists (Supabase Realtime or an IoT bridge), fetch it in
 * `refresh` and write it through `updateFarmVitals`.
 */

import { useKilimoStore } from '../store/useKilimoStore';

export function useFarmVitals() {
  const farmVitals = useKilimoStore((s) => s.farmVitals);

  return {
    vitals: farmVitals,
    refresh: async () => {},
  };
}
