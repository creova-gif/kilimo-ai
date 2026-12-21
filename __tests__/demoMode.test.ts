// AsyncStorage is touched at module load (persist middleware); use the bundled mock.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import {
  DEMO_AGRO_ID,
  DEMO_ID_PREFIX,
  DEMO_LABELS,
  buildDemoForecast,
  buildDemoVitals,
  buildDemoWeather,
  isDemoId,
} from '../lib/demo/demoData';
import { useKilimoStore } from '../store/useKilimoStore';
import { useFarmDataStore } from '../store/useFarmDataStore';
import { pushLedgerEntry } from '../lib/credit/ledgerSync';

const initial = () => useKilimoStore.getState();

beforeEach(() => {
  useFarmDataStore.setState(useFarmDataStore.getInitialState(), true);
  // Always start from a signed-out, non-demo state.
  useKilimoStore.setState({
    isDemoMode: false,
    isAuthenticated: false,
    onboardingComplete: false,
    agroId: null,
    farmProfile: null,
    syncQueue: [],
  });
});

describe('demo data', () => {
  it('uses an unmistakable DEMO- identity that a minted RillBadge can never match', () => {
    expect(DEMO_AGRO_ID.id.startsWith(DEMO_ID_PREFIX)).toBe(true);
    expect(isDemoId(DEMO_AGRO_ID.id)).toBe(true);
    expect(isDemoId('12345678901234567890')).toBe(false);
    expect(isDemoId(null)).toBe(false);
    expect(DEMO_AGRO_ID.verificationStatus).toBe('unverified');
  });

  it('labels the banner in both languages', () => {
    expect(DEMO_LABELS.banner.sw).toMatch(/ONYESHO/);
    expect(DEMO_LABELS.banner.en).toMatch(/DEMO/);
  });

  it('builds a deterministic 5-day forecast for a given date', () => {
    const now = new Date('2026-10-26T08:00:00Z'); // a Monday
    const f = buildDemoForecast('en', now);
    expect(f).toHaveLength(5);
    expect(f[0].day).toBe('Monday');
    expect(f[0].date).toBe('26 Oct');
    expect(buildDemoForecast('sw', now)[0].day).toBe('Jumatatu');
    expect(f.every((d) => d.high > d.low)).toBe(true);
  });

  it('localises the weather label', () => {
    expect(buildDemoWeather('sw').conditionLabel).toBe('Mawingu');
    expect(buildDemoWeather('en').conditionLabel).toBe('Partly cloudy');
    expect(buildDemoVitals(new Date('2026-01-01T00:00:00Z')).lastUpdated).toBe(
      '2026-01-01T00:00:00.000Z'
    );
  });
});

describe('demo mode store transitions', () => {
  it('enterDemoMode seeds a throwaway session and clears any queued sync items', () => {
    useKilimoStore.setState({
      syncQueue: [{ id: 's1', type: 'task_complete', payload: {}, createdAt: 'x', retries: 0 }],
    });
    initial().enterDemoMode();
    const s = initial();
    expect(s.isDemoMode).toBe(true);
    expect(s.isAuthenticated).toBe(true);
    expect(s.onboardingComplete).toBe(true);
    expect(isDemoId(s.agroId?.id)).toBe(true);
    expect(s.farmProfile?.region).toBe('Arusha');
    expect(s.syncQueue).toEqual([]);
  });

  it('exitDemoMode leaves no demo identity, profile or queued data behind', () => {
    initial().enterDemoMode();
    initial().addToSyncQueue({ type: 'task_complete', payload: { taskId: 't1' } });
    initial().exitDemoMode();
    const s = initial();
    expect(s.isDemoMode).toBe(false);
    expect(s.isAuthenticated).toBe(false);
    expect(s.onboardingComplete).toBe(false);
    expect(s.agroId).toBeNull();
    expect(s.farmProfile).toBeNull();
    expect(s.syncQueue).toEqual([]);
  });

  it('temporarily seeds the feature stores and restores real local records on exit', () => {
    const realLedger = {
      id: 'l_real',
      date: '2026-10-01T00:00:00.000Z',
      category: 'Sale · Maize',
      description: 'Real local record',
      amountTZS: 125_000,
    };
    useFarmDataStore.setState({ ledger: [realLedger] });

    initial().enterDemoMode();
    const demo = useFarmDataStore.getState();
    expect(demo.livestock.length).toBeGreaterThan(0);
    expect(demo.inventory.length).toBeGreaterThan(0);
    expect(demo.orders.length).toBeGreaterThan(0);
    expect(demo.consultations.length).toBeGreaterThan(0);
    expect(demo.ledger.length).toBeGreaterThan(1);
    expect(demo.ledger.every((entry) => entry.id.startsWith('demo_'))).toBe(true);
    expect(
      demo.insurance.some((policy) => policy.status === 'active' && policy.id.startsWith('demo_'))
    ).toBe(true);
    expect(demo.groups.some((group) => group.joined && group.id.startsWith('demo_'))).toBe(true);

    initial().exitDemoMode();
    const restored = useFarmDataStore.getState();
    expect(restored.ledger).toEqual([realLedger]);
    expect(restored.livestock).toEqual([]);
    expect(restored.inventory).toEqual([]);
    expect(restored.orders).toEqual([]);
    expect(restored.consultations).toEqual([]);
    expect(restored.insurance.every((policy) => policy.status === 'browse')).toBe(true);
    expect(restored.groups.some((group) => group.joined)).toBe(false);
  });

  it('does not replace the original snapshot when demo entry is repeated', () => {
    useFarmDataStore.setState({
      inventory: [
        {
          id: 'i_real',
          name: 'Real stock',
          category: 'other',
          unit: 'piece',
          qty: 2,
          lowStockAt: 1,
        },
      ],
    });

    initial().enterDemoMode();
    initial().enterDemoMode();
    initial().exitDemoMode();

    expect(useFarmDataStore.getState().inventory.map((item) => item.id)).toEqual(['i_real']);
  });

  it('blocks demo ledger records before any backend session lookup', async () => {
    // CRE-179: the demoMode option is gone — anything without an explicit
    // 'synthetic' source fails closed as 'legal_hold' instead.
    const result = await pushLedgerEntry({
      id: 'demo_ledger_new',
      date: '2026-10-26T00:00:00.000Z',
      category: 'Sale · Maize',
      description: 'Sample entry',
      amountTZS: 50_000,
    });

    expect(result).toEqual({ ok: false, reason: 'legal_hold' });
  });

  it('a real sign-in ends demo mode so sample data cannot mix with a real account', () => {
    initial().enterDemoMode();
    initial().setAgroId({ ...DEMO_AGRO_ID, id: '12345678901234567890' });
    expect(initial().isDemoMode).toBe(false);
    expect(initial().isAuthenticated).toBe(true);
    expect(useFarmDataStore.getState().ledger).toEqual([]);
  });

  it('clearAgroId and resetOnboarding both end demo mode', () => {
    initial().enterDemoMode();
    initial().clearAgroId();
    expect(initial().isDemoMode).toBe(false);

    initial().enterDemoMode();
    initial().resetOnboarding();
    expect(initial().isDemoMode).toBe(false);
    expect(initial().agroId).toBeNull();
  });

  it('is off by default for a fresh install', () => {
    // The persisted default must never start users in demo mode.
    expect(useKilimoStore.getInitialState().isDemoMode).toBe(false);
  });
});
