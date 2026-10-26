import { useQuery } from '@tanstack/react-query';
import { fetchCurrent, fetchForecast, weatherConfigured, WeatherError } from '../lib/weather';
import { useKilimoStore } from '../store/useKilimoStore';
import { buildDemoForecast, buildDemoWeather } from '../lib/demo/demoData';

export type WeatherErrorKind = 'not_configured' | 'unknown_location' | 'network' | 'unknown' | null;

function classifyError(err: unknown): WeatherErrorKind {
  if (!err) return null;
  if (err instanceof WeatherError) return err.kind;
  return 'network';
}

/**
 * T206 — Live weather for the Climate tab.
 * Uses the user's farm region from onboarding; falls back to Arusha so the
 * tab is never empty on fresh installs. Cached 30 min, retried twice on failure.
 */
export function useWeather() {
  const farmProfile = useKilimoStore((s) => s.farmProfile);
  const isDemoMode = useKilimoStore((s) => s.isDemoMode);
  const language = useKilimoStore((s) => s.language);
  const location = farmProfile?.region?.trim() || 'Arusha,TZ';

  // Demo mode never calls the weather API; it returns labelled sample data instead.
  const enabled = weatherConfigured() && !isDemoMode;

  const current = useQuery({
    queryKey: ['weather', 'current', location],
    queryFn: () => fetchCurrent(location),
    enabled,
    staleTime: 30 * 60 * 1000,
    retry: 2,
  });

  const forecast = useQuery({
    queryKey: ['weather', 'forecast', location],
    queryFn: () => fetchForecast(location),
    enabled,
    staleTime: 30 * 60 * 1000,
    retry: 2,
  });

  const rawErr = current.error || forecast.error;

  if (isDemoMode) {
    return {
      configured: true,
      location: 'Arusha',
      current: buildDemoWeather(language),
      forecast: buildDemoForecast(language),
      loading: false,
      fetching: false,
      error: null,
      errorKind: null as WeatherErrorKind,
      refetch: async () => {},
    };
  }

  return {
    configured: enabled,
    location,
    current: current.data,
    forecast: forecast.data,
    loading: current.isLoading || forecast.isLoading,
    fetching: current.isFetching || forecast.isFetching,
    error: rawErr,
    errorKind: classifyError(rawErr),
    refetch: async () => {
      await Promise.all([current.refetch(), forecast.refetch()]);
    },
  };
}
