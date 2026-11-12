import { beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetNominatimStateForTest, searchNominatimPlaces } from './nominatim';

describe('nominatim search policy enforcement', () => {
  beforeEach(() => {
    __resetNominatimStateForTest();
  });

  it('enforces at least 1.1s between distinct network requests', async () => {
    let t = 10_000;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [
        {
          place_id: 1,
          name: 'Kumaraswamy Layout',
          display_name: 'Kumaraswamy Layout, Bengaluru',
          lat: '12.9056',
          lon: '77.5641',
        },
      ],
    });

    const first = await searchNominatimPlaces('Kumaraswamy Layout', {
      fetchImpl: fetchMock,
      nowFn: () => t,
    });
    expect(first).toHaveLength(1);
    expect(first[0].lat).toBe(12.9056);

    t += 500; // < 1100ms later
    await expect(
      searchNominatimPlaces('Jayanagar 4th Block', {
        fetchImpl: fetchMock,
        nowFn: () => t,
      })
    ).rejects.toThrow(/wait a second/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    t += 700; // >= 1200ms after first
    await searchNominatimPlaces('Jayanagar 4th Block', {
      fetchImpl: fetchMock,
      nowFn: () => t,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('caches identical queries without hitting Nominatim again', async () => {
    let t = 10_000;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [
        { place_id: 9, name: 'Lalbagh', display_name: 'Lalbagh, Bengaluru', lat: '12.9507', lon: '77.5848' },
      ],
    });

    await searchNominatimPlaces('Lalbagh', { fetchImpl: fetchMock, nowFn: () => t });
    t += 100;
    const cached = await searchNominatimPlaces('lalbagh', { fetchImpl: fetchMock, nowFn: () => t });
    expect(cached[0].name).toBe('Lalbagh');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

