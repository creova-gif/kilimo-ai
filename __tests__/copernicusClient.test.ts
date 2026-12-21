import { fetchLiveCopernicusStats } from '../lib/compliance/copernicusClient';
import { invokeAuthedFunction } from '../lib/supabase';

jest.mock('../lib/supabase', () => ({
  invokeAuthedFunction: jest.fn(),
}));

const mockedInvoke = invokeAuthedFunction as jest.Mock;

const COORDS: [number, number][] = [
  [-1.0, 36.8],
  [-1.0, 36.81],
  [-0.99, 36.81],
];

describe('fetchLiveCopernicusStats', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns live stats when the edge function returns configured data', async () => {
    mockedInvoke.mockResolvedValue({
      data: {
        configured: true,
        baseline: { date: '2020-01-01', canopyCoverPct: 84.5, ndvi: 0.78, cloudCoverPct: 1.1 },
        current: { date: '2025-01-01', canopyCoverPct: 80.1, ndvi: 0.74, cloudCoverPct: 0.9 },
        intervals: 6,
        rawRasterDownloaded: false,
      },
      error: null,
    });

    const result = await fetchLiveCopernicusStats(COORDS, 'POLY-1');

    expect(result.status).toBe('live');
    if (result.status === 'live') {
      expect(result.stats.baseline.canopyCoverPct).toBe(84.5);
      expect(result.stats.current.ndvi).toBe(0.74);
      expect(result.stats.rawRasterDownloaded).toBe(false);
    }
    expect(mockedInvoke).toHaveBeenCalledWith('copernicus-statistics', {
      body: { coordinates: COORDS, parcelId: 'POLY-1' },
    });
  });

  it('returns unconfigured when credentials are absent', async () => {
    mockedInvoke.mockResolvedValue({ data: { configured: false }, error: null });
    const result = await fetchLiveCopernicusStats(COORDS);
    expect(result.status).toBe('unconfigured');
  });

  it('returns error when the edge function reports a failure', async () => {
    mockedInvoke.mockResolvedValue({
      data: { configured: true, error: 'statistics_request_failed', detail: 'HTTP 502' },
      error: null,
    });
    const result = await fetchLiveCopernicusStats(COORDS);
    expect(result.status).toBe('error');
    if (result.status === 'error') {
      expect(result.message).toBe('statistics_request_failed');
    }
  });

  it('returns error when invoke itself fails', async () => {
    mockedInvoke.mockResolvedValue({ data: null, error: { message: 'FunctionsFetchError' } });
    const result = await fetchLiveCopernicusStats(COORDS);
    expect(result).toEqual({ status: 'error', message: 'FunctionsFetchError' });
  });

  it('returns error on incomplete payload (missing current observation)', async () => {
    mockedInvoke.mockResolvedValue({
      data: { configured: true, baseline: { canopyCoverPct: 80, ndvi: 0.7 } },
      error: null,
    });
    const result = await fetchLiveCopernicusStats(COORDS);
    expect(result.status).toBe('error');
  });
});
