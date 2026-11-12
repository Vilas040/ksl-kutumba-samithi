import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import { CONTROL_INPUT_CLASSES, getButtonClasses } from './ui';
import { searchNominatimPlaces } from '../lib/nominatim';
import { MAX_PLANNED_LOCATION_NAME_LENGTH } from '../lib/organiseHelpers';

// Default center: Kumaraswamy Layout, Bengaluru
const DEFAULT_LAT = 12.9056;
const DEFAULT_LNG = 77.5641;

function createPinIcon() {
  return L.divIcon({
    className: 'ksl-leaflet-pin',
    html: `<div style="width:30px;height:38px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 3px 5px rgba(0,0,0,0.35));"><svg width="28" height="36" viewBox="0 0 28 36" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M14 1C6.82 1 1 6.82 1 14c0 9.75 13 21 13 21s13-11.25 13-21C27 6.82 21.18 1 14 1z" fill="#c24914" stroke="#ffffff" stroke-width="2"/><circle cx="14" cy="14" r="5" fill="#ffffff"/></svg></div>`,
    iconSize: [30, 38],
    iconAnchor: [15, 36],
  });
}

export default function LocationPickerMap({
  locationName = '',
  lat = null,
  lng = null,
  onChange,
  readOnly = false,
  heightClass = 'h-56 sm:h-64',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const onChangeRef = useRef(onChange);
  const locationNameRef = useRef(locationName);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [results, setResults] = useState([]);

  onChangeRef.current = onChange;
  locationNameRef.current = locationName;

  const hasCoords =
    lat !== null &&
    lat !== undefined &&
    lng !== null &&
    lng !== undefined &&
    Number.isFinite(Number(lat)) &&
    Number.isFinite(Number(lng));

  const displayLat = hasCoords ? Number(lat) : DEFAULT_LAT;
  const displayLng = hasCoords ? Number(lng) : DEFAULT_LNG;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return undefined;

    const map = L.map(el, {
      center: [displayLat, displayLng],
      zoom: hasCoords ? 15 : 14,
      zoomControl: true,
      scrollWheelZoom: false,
      attributionControl: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    mapRef.current = map;

    if (!readOnly || hasCoords) {
      const marker = L.marker([displayLat, displayLng], {
        draggable: !readOnly,
        icon: createPinIcon(),
      }).addTo(map);
      markerRef.current = marker;

      if (!readOnly) {
        const updateCoords = (pos) => {
          const nextLat = Number(pos.lat.toFixed(6));
          const nextLng = Number(pos.lng.toFixed(6));
          const curName = String(locationNameRef.current || '').trim();
          const useAutoName = !curName || curName.startsWith('Pinned spot (');
          onChangeRef.current?.({
            locationName: useAutoName
              ? `Pinned spot (${nextLat}, ${nextLng})`
              : curName,
            lat: nextLat,
            lng: nextLng,
          });
        };

        marker.on('dragend', () => {
          updateCoords(marker.getLatLng());
        });

        map.on('click', (ev) => {
          marker.setLatLng(ev.latlng);
          updateCoords(ev.latlng);
        });
      }
    }

    // Ensure Leaflet sizes tiles cleanly after sheet mount transitions
    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 180);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Initialize map once per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly]);

  // Sync external lat/lng updates (e.g. search pick or clear)
  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map) return;

    if (hasCoords) {
      if (marker) {
        marker.setLatLng([displayLat, displayLng]);
      } else {
        const nextMarker = L.marker([displayLat, displayLng], {
          draggable: !readOnly,
          icon: createPinIcon(),
        }).addTo(map);
        markerRef.current = nextMarker;
      }
      map.setView([displayLat, displayLng], Math.max(map.getZoom(), 15), {
        animate: true,
      });
    } else if (!readOnly && marker) {
      marker.setLatLng([DEFAULT_LAT, DEFAULT_LNG]);
      map.setView([DEFAULT_LAT, DEFAULT_LNG], 14, { animate: false });
    }
  }, [hasCoords, displayLat, displayLng, readOnly]);

  async function handleSearch() {
    setSearchError('');
    setSearching(true);
    try {
      const found = await searchNominatimPlaces(searchQuery);
      setResults(found);
      if (found.length === 0) {
        setSearchError('No matching places found. Try a broader search or drag the pin.');
      }
    } catch (err) {
      setSearchError(err?.message || 'Could not search places right now.');
    } finally {
      setSearching(false);
    }
  }

  function handlePickResult(item) {
    onChange?.({
      locationName: item.name,
      lat: item.lat,
      lng: item.lng,
    });
    setResults([]);
    setSearchError('');
  }

  function handleClear() {
    setResults([]);
    setSearchError('');
    setSearchQuery('');
    onChange?.({
      locationName: '',
      lat: null,
      lng: null,
    });
  }

  return (
    <div className="space-y-2.5 min-w-0">
      {!readOnly ? (
        <div className="space-y-2">
          <div className="flex items-stretch gap-2 min-w-0">
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 text-[var(--ksl-text-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search place or landmark"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSearch();
                  }
                }}
                placeholder="Search place (press Search)..."
                className={`${CONTROL_INPUT_CLASSES} pl-10`}
              />
            </div>
            <button
              type="button"
              onClick={handleSearch}
              disabled={searching}
              className={`${getButtonClasses({ variant: 'secondary', size: 'sm' })} shrink-0`}
            >
              {searching ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <span>Search</span>
              )}
            </button>
          </div>

          {searchError ? (
            <p className="text-xs text-[var(--ksl-danger-text)] break-words" role="status">
              {searchError}
            </p>
          ) : null}

          {results.length > 0 ? (
            <div className="rounded-2xl border border-[var(--ksl-border)] bg-[var(--ksl-surface-subtle)] divide-y divide-[var(--ksl-border)] overflow-hidden">
              {results.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handlePickResult(item)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-left hover:bg-[var(--ksl-surface-hover)] transition-colors cursor-pointer flex items-start gap-2.5 min-w-0"
                >
                  <MapPin
                    className="w-4 h-4 text-[var(--ksl-saffron-text)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--ksl-text)] break-words">
                      {item.name}
                    </p>
                    <p className="text-xs text-[var(--ksl-text-muted)] break-words">
                      {item.displayName}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="relative rounded-2xl border border-[var(--ksl-border)] overflow-hidden bg-[var(--ksl-surface-subtle)]">
        <div
          ref={containerRef}
          className={`w-full ${heightClass} z-0`}
          aria-label="OpenStreetMap location map"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ksl-text-muted)]">
        <span>
          &copy; OpenStreetMap contributors &bull; Nominatim search (button press only)
        </span>
        {!readOnly ? (
          <span>Drag pin or tap map to adjust spot</span>
        ) : null}
      </div>

      {!readOnly ? (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="organise-location-name"
              className="text-xs font-bold text-[var(--ksl-text)]"
            >
              Place name {hasCoords ? '(pinned)' : '(optional)'}
            </label>
            {hasCoords || locationName ? (
              <button
                type="button"
                onClick={handleClear}
                className="min-h-[44px] px-2.5 rounded-xl text-xs font-bold text-[var(--ksl-danger-text)] hover:bg-[var(--ksl-danger-soft)] inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear location</span>
              </button>
            ) : null}
          </div>
          <input
            id="organise-location-name"
            type="text"
            maxLength={MAX_PLANNED_LOCATION_NAME_LENGTH}
            value={locationName}
            onChange={(e) =>
              onChange?.({
                locationName: e.target.value,
                lat: hasCoords ? Number(lat) : null,
                lng: hasCoords ? Number(lng) : null,
              })
            }
            placeholder="e.g., Central Tiffin Room or KSL Corner"
            className={CONTROL_INPUT_CLASSES}
          />
          {hasCoords ? (
            <p className="text-[11px] text-[var(--ksl-text-subtle)] ksl-num">
              Coordinates: {Number(lat).toFixed(5)}, {Number(lng).toFixed(5)}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
