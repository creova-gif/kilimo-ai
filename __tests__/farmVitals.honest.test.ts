jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import { useKilimoStore } from '../store/useKilimoStore';
import { generateRecommendations } from '../lib/recommendations';

describe('farm vitals honesty', () => {
  beforeEach(() => useKilimoStore.getState().exitDemoMode());

  it('starts with no vitals and no seeded notifications', () => {
    const s = useKilimoStore.getState();
    expect(s.hasFarmVitals).toBe(false);
    expect(s.notifications).toEqual([]);
    expect(s.unreadCount).toBe(0);
  });

  it('marks vitals available in demo and clears them on exit', () => {
    useKilimoStore.getState().enterDemoMode();
    expect(useKilimoStore.getState().hasFarmVitals).toBe(true);
    useKilimoStore.getState().exitDemoMode();
    const s = useKilimoStore.getState();
    expect(s.hasFarmVitals).toBe(false);
    expect(s.farmVitals.moisture).toBe(0);
  });

  it('marks vitals available once a real reading is written', () => {
    useKilimoStore.getState().updateFarmVitals({ moisture: 31 });
    expect(useKilimoStore.getState().hasFarmVitals).toBe(true);
  });

  it('makes no vitals-based recommendations without vitals', () => {
    const recs = generateRecommendations({ profile: null, vitals: null, language: 'en' });
    expect(recs.some((r) => r.category === 'irrigation' || r.category === 'soil')).toBe(false);
    expect(recs.some((r) => /is up|imepanda/.test(r.title))).toBe(false);
  });
});
