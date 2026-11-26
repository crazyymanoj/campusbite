/// <reference types="google.maps" />
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  CheckCircle2,
  ExternalLink,
  MapPin,
  Navigation,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import { useCampusBite } from '../../context/CampusBiteContext';
import { CAMPUS_LOCATIONS, LPU_CAMPUS_CENTER } from '../../data/seedData';
import type {
  BreakEvaluation,
  LatLngLiteral,
  LocationDistance,
} from '../../types/campus';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
const LPU_CACHE_KEY = 'campusbite_lpu_places_v1';

interface GroundingPlace {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets?: string[];
}

interface GroundingResult {
  text: string;
  places: GroundingPlace[];
}

interface ResolvedLandmark {
  locationId: string;
  displayName: string;
  lat: number;
  lng: number;
  formattedAddress?: string;
  googleMapsUri?: string;
}

interface RealFoodSpot {
  id: string;
  title: string;
  lat: number;
  lng: number;
  formattedAddress?: string;
  rating?: number;
  googleMapsUri?: string;
}

interface CachedLpuPlaces {
  landmarks: Record<string, ResolvedLandmark>;
  foodSpots: RealFoodSpot[];
}

const OUTLET_ANCHOR_BY_ID: Record<
  string,
  { locationId: string; latOffset: number; lngOffset: number }
> = {
  'outlet-snacks': { locationId: 'loc-unimall', latOffset: -0.00018, lngOffset: -0.00014 },
  'outlet-juice': { locationId: 'loc-block34', latOffset: 0.00015, lngOffset: 0.00018 },
  'outlet-cafe': { locationId: 'loc-block32', latOffset: -0.00014, lngOffset: 0.0002 },
  'outlet-south': { locationId: 'loc-library', latOffset: 0.00018, lngOffset: -0.00016 },
};

function isQuotaError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : JSON.stringify(err || '');
  return (
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('quota')
  );
}

function readCachedLpuPlaces(): CachedLpuPlaces | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(LPU_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedLpuPlaces;
    if (parsed && parsed.landmarks && Array.isArray(parsed.foodSpots)) {
      return parsed;
    }
  } catch {
    // Ignore cache read error
  }
  return null;
}

function writeCachedLpuPlaces(payload: CachedLpuPlaces) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(LPU_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore cache write error
  }
}

function extractLatLng(
  loc: google.maps.LatLng | google.maps.LatLngLiteral | null | undefined
): LatLngLiteral | null {
  if (!loc) return null;
  if (typeof (loc as google.maps.LatLng).lat === 'function') {
    const g = loc as google.maps.LatLng;
    return { lat: g.lat(), lng: g.lng() };
  }
  const lit = loc as google.maps.LatLngLiteral;
  if (typeof lit.lat === 'number' && typeof lit.lng === 'number') {
    return { lat: lit.lat, lng: lit.lng };
  }
  return null;
}

function OutletMarker({
  evaluation,
  isSelected,
  onSelect,
  onOpenMenu,
}: {
  evaluation: BreakEvaluation;
  isSelected: boolean;
  onSelect: (key: string | null) => void;
  onOpenMenu: (id: string) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const markerKey = `outlet:${evaluation.outlet.id}`;

  const pinColors =
    evaluation.fitStatus === 'fits'
      ? { background: '#16A34A', borderColor: '#166534', glyphColor: '#FFFFFF' }
      : evaluation.fitStatus === 'tight'
        ? { background: '#D97706', borderColor: '#92400E', glyphColor: '#FFFFFF' }
        : { background: '#DC2626', borderColor: '#991B1B', glyphColor: '#FFFFFF' };

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={evaluation.outlet.coordinates}
        title={`${evaluation.outlet.name} (~${evaluation.totalEstimatedMinutes}m total)`}
        onClick={() => onSelect(isSelected ? null : markerKey)}
      >
        <Pin
          background={pinColors.background}
          borderColor={pinColors.borderColor}
          glyphColor={pinColors.glyphColor}
          scale={isSelected ? 1.25 : 1.05}
        />
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={260}
          onCloseClick={() => onSelect(null)}
        >
          <div className="p-1 space-y-1.5 text-slate-900">
            <p className="text-xs font-bold leading-snug">
              {evaluation.outlet.name}
            </p>
            <p className="text-[11px] text-slate-600">
              {evaluation.outlet.zoneLabel} · LPU
            </p>
            <p className="text-[11px] font-mono text-slate-700">
              {evaluation.distanceMeters}m ({evaluation.walkingMinutes}m walk) · ~
              {evaluation.prepWaitMinutes}m wait ·{' '}
              <strong>{evaluation.totalEstimatedMinutes}m total</strong>
            </p>
            <p className="text-[11px] font-semibold text-emerald-700">
              {evaluation.capacity.queueLabel}
            </p>
            <button
              type="button"
              onClick={() => onOpenMenu(evaluation.outlet.id)}
              className="mt-1 w-full px-2.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer"
            >
              Open Outlet Menu
            </button>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function LandmarkMarker({
  locationId,
  name,
  zone,
  position,
  formattedAddress,
  googleMapsUri,
  isActive,
  isSelected,
  onSelect,
  onSetActiveLocation,
}: {
  locationId: string;
  name: string;
  zone: string;
  position: LatLngLiteral;
  formattedAddress?: string;
  googleMapsUri?: string;
  isActive: boolean;
  isSelected: boolean;
  onSelect: (key: string | null) => void;
  onSetActiveLocation: (locId: string) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const markerKey = `landmark:${locationId}`;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={position}
        title={isActive ? `You are at ${name}` : `${name} (${zone})`}
        onClick={() => onSelect(isSelected ? null : markerKey)}
      >
        <Pin
          background={isActive ? '#0F172A' : '#475569'}
          borderColor="#020617"
          glyphColor="#FFFFFF"
          scale={isActive ? 1.2 : 0.95}
        />
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={250}
          onCloseClick={() => onSelect(null)}
        >
          <div className="p-1 space-y-1.5 text-slate-900">
            <p className="text-xs font-bold leading-snug">{name}</p>
            <p className="text-[11px] text-slate-600">
              {formattedAddress || zone}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {!isActive && (
                <button
                  type="button"
                  onClick={() => {
                    onSetActiveLocation(locationId);
                    onSelect(null);
                  }}
                  className="px-2.5 py-1 text-[11px] font-semibold text-white bg-slate-900 rounded hover:bg-slate-800 cursor-pointer"
                >
                  Set as My Block
                </button>
              )}
              {googleMapsUri && (
                <a
                  href={googleMapsUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                >
                  <span>Google Maps</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function RealFoodSpotMarker({
  spot,
  isSelected,
  onSelect,
}: {
  spot: RealFoodSpot;
  isSelected: boolean;
  onSelect: (key: string | null) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const markerKey = `spot:${spot.id}`;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: spot.lat, lng: spot.lng }}
        title={spot.title}
        onClick={() => onSelect(isSelected ? null : markerKey)}
      >
        <Pin
          background="#2563EB"
          borderColor="#1E40AF"
          glyphColor="#FFFFFF"
          scale={isSelected ? 1.15 : 0.92}
        />
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={250}
          onCloseClick={() => onSelect(null)}
        >
          <div className="p-1 space-y-1.5 text-slate-900">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-bold leading-snug">{spot.title}</p>
              {typeof spot.rating === 'number' && (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-amber-700 shrink-0">
                  <Star className="w-3 h-3 fill-amber-500 text-amber-500" aria-hidden="true" />
                  <span>{spot.rating.toFixed(1)}</span>
                </span>
              )}
            </div>
            {spot.formattedAddress && (
              <p className="text-[11px] text-slate-600">{spot.formattedAddress}</p>
            )}
            {spot.googleMapsUri && (
              <a
                href={spot.googleMapsUri}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 pt-0.5 text-[11px] font-semibold text-blue-700 hover:underline"
              >
                <span>Open in Google Maps</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function LpuConnectedMapContent({
  evaluations,
}: {
  evaluations: BreakEvaluation[];
}) {
  const {
    session,
    outlets,
    openOutletMenu,
    updateStudentContext,
    applyResolvedOutletDistances,
  } = useCampusBite();
  const loadingStatus = useApiLoadingStatus();
  const placesLib = useMapsLibrary('places');
  const geometryLib = useMapsLibrary('geometry');

  const activeLocationSeed =
    CAMPUS_LOCATIONS.find((l) => l.id === session.locationId) ||
    CAMPUS_LOCATIONS[0];

  const [landmarks, setLandmarks] = useState<Record<string, ResolvedLandmark>>({});
  const [foodSpots, setFoodSpots] = useState<RealFoodSpot[]>([]);
  const [placesStatus, setPlacesStatus] = useState<'idle' | 'loading' | 'ready'>('idle');
  const [selectedMarkerKey, setSelectedMarkerKey] = useState<string | null>(null);

  const [searchText, setSearchText] = useState(
    'Cafes, food court, or snacks near UniMall LPU'
  );
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [groundingSummary, setGroundingSummary] = useState<GroundingResult | null>(
    null
  );
  const [userCoords, setUserCoords] = useState<LatLngLiteral | null>(null);

  const appliedDistancesRef = useRef(false);
  const loadedPlacesRef = useRef(false);

  const activeCoords = useMemo(() => {
    const resolved = landmarks[activeLocationSeed.id];
    return resolved
      ? { lat: resolved.lat, lng: resolved.lng }
      : activeLocationSeed.coordinates;
  }, [landmarks, activeLocationSeed]);

  const [camera, setCamera] = useState({
    center: activeCoords,
    zoom: 16,
  });

  useEffect(() => {
    setCamera((prev) => ({
      ...prev,
      center: activeCoords,
    }));
  }, [activeCoords]);

  const handleCameraChanged = useCallback(
    (ev: { detail: { center: { lat: number; lng: number }; zoom: number } }) => {
      setCamera({ center: ev.detail.center, zoom: ev.detail.zoom });
    },
    []
  );

  // Sync distances using geometry library once landmarks resolve
  const syncRealCampusDistances = useCallback(
    (resolvedLandmarks: Record<string, ResolvedLandmark>) => {
      if (!geometryLib || appliedDistancesRef.current) return;

      const outletCoords: Record<string, LatLngLiteral> = {};
      for (const outlet of outlets) {
        const anchor = OUTLET_ANCHOR_BY_ID[outlet.id];
        const lm = anchor ? resolvedLandmarks[anchor.locationId] : undefined;
        if (lm && anchor) {
          outletCoords[outlet.id] = {
            lat: Number((lm.lat + anchor.latOffset).toFixed(6)),
            lng: Number((lm.lng + anchor.lngOffset).toFixed(6)),
          };
        } else {
          outletCoords[outlet.id] = outlet.coordinates;
        }
      }

      const distancesByOutlet: Record<string, Record<string, LocationDistance>> = {};
      for (const outlet of outlets) {
        const oCoord = outletCoords[outlet.id];
        const perLoc: Record<string, LocationDistance> = {};

        for (const loc of CAMPUS_LOCATIONS) {
          const lm = resolvedLandmarks[loc.id];
          const lCoord = lm ? { lat: lm.lat, lng: lm.lng } : loc.coordinates;
          const rawMeters = geometryLib.spherical.computeDistanceBetween(
            lCoord,
            oCoord
          );
          const meters = Math.max(45, Math.min(950, Math.round(rawMeters)));
          const walkingMinutes = Math.max(1, Math.round(meters / 75));
          perLoc[loc.id] = { distanceMeters: meters, walkingMinutes };
        }
        distancesByOutlet[outlet.id] = perLoc;
      }

      appliedDistancesRef.current = true;
      applyResolvedOutletDistances(outletCoords, distancesByOutlet);
    },
    [geometryLib, outlets, applyResolvedOutletDistances]
  );

  // Load real LPU places via Google Maps Places API (New) with sessionStorage cache
  useEffect(() => {
    if (!placesLib || loadedPlacesRef.current) return;
    loadedPlacesRef.current = true;

    const cached = readCachedLpuPlaces();
    if (cached && Object.keys(cached.landmarks).length > 0) {
      setLandmarks(cached.landmarks);
      setFoodSpots(cached.foodSpots);
      setPlacesStatus('ready');
      syncRealCampusDistances(cached.landmarks);
      return;
    }

    let cancelled = false;
    const loadLpuPlaces = async () => {
      setPlacesStatus('loading');
      const nextLandmarks: Record<string, ResolvedLandmark> = {};
      let nextFoodSpots: RealFoodSpot[] = [];

      try {
        // Resolve the 4 real LPU campus blocks/landmarks (UniMall, Block 34, Central Library, Block 32)
        await Promise.all(
          CAMPUS_LOCATIONS.map(async (loc) => {
            try {
              const { places } = await placesLib.Place.searchByText({
                textQuery: loc.searchQuery,
                fields: ['displayName', 'location', 'formattedAddress', 'googleMapsURI'],
                locationBias: LPU_CAMPUS_CENTER,
                region: 'in',
                maxResultCount: 1,
                internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
              });
              const match = places[0];
              const coords = extractLatLng(match?.location);
              if (match && coords) {
                nextLandmarks[loc.id] = {
                  locationId: loc.id,
                  displayName: match.displayName || loc.name,
                  lat: coords.lat,
                  lng: coords.lng,
                  formattedAddress: match.formattedAddress || undefined,
                  googleMapsUri: match.googleMapsURI || undefined,
                };
              }
            } catch (err) {
              if (isQuotaError(err)) {
                window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
              }
            }
          })
        );

        // Fetch real nearby food courts & cafes inside LPU Phagwara
        try {
          const { places } = await placesLib.Place.searchByText({
            textQuery:
              'food court cafes restaurants UniMall Lovely Professional University Phagwara',
            fields: [
              'displayName',
              'location',
              'formattedAddress',
              'googleMapsURI',
              'rating',
            ],
            locationBias: LPU_CAMPUS_CENTER,
            region: 'in',
            maxResultCount: 8,
            internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
          });

          nextFoodSpots = places
            .map((p: google.maps.places.Place, idx: number): RealFoodSpot | null => {
              const coords = extractLatLng(p.location);
              if (!coords || !p.displayName) return null;
              return {
                id: p.id || `lpu-spot-${idx}`,
                title: p.displayName,
                lat: coords.lat,
                lng: coords.lng,
                formattedAddress: p.formattedAddress || undefined,
                rating: typeof p.rating === 'number' ? p.rating : undefined,
                googleMapsUri: p.googleMapsURI || undefined,
              };
            })
            .filter((item: RealFoodSpot | null): item is RealFoodSpot => item !== null);
        } catch (err) {
          if (isQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
        }

        if (cancelled) return;

        if (
          Object.keys(nextLandmarks).length > 0 ||
          nextFoodSpots.length > 0
        ) {
          writeCachedLpuPlaces({
            landmarks: nextLandmarks,
            foodSpots: nextFoodSpots,
          });
        }

        setLandmarks(nextLandmarks);
        setFoodSpots(nextFoodSpots);
        setPlacesStatus('ready');
        syncRealCampusDistances(nextLandmarks);
      } catch {
        if (!cancelled) setPlacesStatus('ready');
      }
    };

    void loadLpuPlaces();
    return () => {
      cancelled = true;
    };
  }, [placesLib, syncRealCampusDistances]);

  // Also sync distances if geometryLib finished loading slightly after cached landmarks
  useEffect(() => {
    if (geometryLib && Object.keys(landmarks).length > 0 && !appliedDistancesRef.current) {
      syncRealCampusDistances(landmarks);
    }
  }, [geometryLib, landmarks, syncRealCampusDistances]);

  const handleUseBrowserLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      () => {
        // Keep LPU coordinates
      },
      { timeout: 4000 }
    );
  };

  const handlePlacesSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchText.trim();
    if (!trimmed) return;

    setSearchBusy(true);
    setSearchError(null);

    try {
      const biasCoords = userCoords ?? activeCoords;

      if (placesLib) {
        const { places } = await placesLib.Place.searchByText({
          textQuery: `${trimmed} Lovely Professional University Phagwara`,
          fields: [
            'displayName',
            'location',
            'formattedAddress',
            'googleMapsURI',
            'rating',
          ],
          locationBias: biasCoords,
          region: 'in',
          maxResultCount: 8,
          internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
        });

        const parsedSpots = places
          .map((p: google.maps.places.Place, idx: number): RealFoodSpot | null => {
            const coords = extractLatLng(p.location);
            if (!coords || !p.displayName) return null;
            return {
              id: p.id || `search-spot-${idx}`,
              title: p.displayName,
              lat: coords.lat,
              lng: coords.lng,
              formattedAddress: p.formattedAddress || undefined,
              rating: typeof p.rating === 'number' ? p.rating : undefined,
              googleMapsUri: p.googleMapsURI || undefined,
            };
          })
          .filter((item: RealFoodSpot | null): item is RealFoodSpot => item !== null);

        setFoodSpots(parsedSpots);
        if (parsedSpots.length > 0) {
          setSelectedMarkerKey(`spot:${parsedSpots[0].id}`);
          setCamera((prev) => ({
            ...prev,
            center: { lat: parsedSpots[0].lat, lng: parsedSpots[0].lng },
          }));
        }
      }

      // Also fetch Gemini Maps Grounding summary if backend is available
      const resp = await fetch('/api/maps-grounding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: `${trimmed} near Lovely Professional University, Phagwara`,
          latitude: biasCoords.lat,
          longitude: biasCoords.lng,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          text?: string;
          places?: GroundingPlace[];
        };
        setGroundingSummary({
          text: data.text || '',
          places: Array.isArray(data.places) ? data.places : [],
        });
      }
    } catch (err) {
      if (isQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setSearchError(
        'Could not complete live LPU place lookup right now. Please try again.'
      );
    } finally {
      setSearchBusy(false);
    }
  };

  const mapFailed =
    loadingStatus === APILoadingStatus.FAILED ||
    loadingStatus === APILoadingStatus.AUTH_FAILURE;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Interactive LPU Google Map */}
      <div className="lg:col-span-7 space-y-2.5">
        {mapFailed ? (
          <div className="h-[360px] w-full rounded-xl border border-slate-200 bg-slate-50 flex flex-col items-center justify-center p-6 text-center space-y-2">
            <MapPin className="w-6 h-6 text-slate-400" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-800">
              Interactive LPU map preview unavailable
            </p>
            <p className="text-xs text-slate-500 max-w-sm">
              Check your Google Maps key configuration or quota status. Outlet
              cards above remain fully interactive.
            </p>
          </div>
        ) : (
          <div className="h-[360px] w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
            <GoogleMap
              mapId="DEMO_MAP_ID"
              center={camera.center}
              zoom={camera.zoom}
              onCameraChanged={handleCameraChanged}
              gestureHandling="greedy"
              disableDefaultUI={false}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: '100%', height: '100%' }}
            >
              {/* LPU Campus Landmarks (UniMall, Block 34, Central Library, Block 32) */}
              {CAMPUS_LOCATIONS.map((loc) => {
                const resolved = landmarks[loc.id];
                const pos = resolved
                  ? { lat: resolved.lat, lng: resolved.lng }
                  : loc.coordinates;
                return (
                  <LandmarkMarker
                    key={loc.id}
                    locationId={loc.id}
                    name={loc.name}
                    zone={loc.zone}
                    position={pos}
                    formattedAddress={resolved?.formattedAddress}
                    googleMapsUri={resolved?.googleMapsUri}
                    isActive={loc.id === session.locationId}
                    isSelected={selectedMarkerKey === `landmark:${loc.id}`}
                    onSelect={setSelectedMarkerKey}
                    onSetActiveLocation={(id) =>
                      updateStudentContext({ locationId: id })
                    }
                  />
                );
              })}

              {/* Randomized CampusBite Outlet Counters */}
              {evaluations.map((ev) => (
                <OutletMarker
                  key={ev.outlet.id}
                  evaluation={ev}
                  isSelected={selectedMarkerKey === `outlet:${ev.outlet.id}`}
                  onSelect={setSelectedMarkerKey}
                  onOpenMenu={openOutletMenu}
                />
              ))}

              {/* Real Google Maps Food Spots at LPU */}
              {foodSpots.map((spot) => (
                <RealFoodSpotMarker
                  key={spot.id}
                  spot={spot}
                  isSelected={selectedMarkerKey === `spot:${spot.id}`}
                  onSelect={setSelectedMarkerKey}
                />
              ))}
            </GoogleMap>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>
            Map centered on Lovely Professional University (Phagwara). Landmarks &amp;
            blue pins show real Google Maps places; random shop counters simulate
            live break queues.
          </span>
          {placesStatus === 'ready' && Object.keys(landmarks).length > 0 && (
            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              <span>Live LPU Places &amp; Distances Synced</span>
            </span>
          )}
        </div>
      </div>

      {/* Real LPU Google Places & Grounded Search */}
      <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-emerald-600" aria-hidden="true" />
              <span>Live LPU Places &amp; Backup Search</span>
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Explore real food spots around UniMall, Central Library &amp; Block 34
              via Google Maps Places.
            </p>
          </div>
          <button
            type="button"
            onClick={handleUseBrowserLocation}
            title="Use my current coordinates"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 shrink-0 cursor-pointer"
          >
            <Navigation className="w-3 h-3" aria-hidden="true" />
            <span>{userCoords ? 'GPS Active' : 'Use GPS'}</span>
          </button>
        </div>

        <form onSubmit={handlePlacesSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              aria-label="Search real food places at LPU"
              placeholder="e.g. UniMall cafes or Central Library snacks"
              className="w-full pl-8 pr-3 py-2 text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <button
            type="submit"
            disabled={searchBusy}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            {searchBusy ? 'Searching...' : 'Find Spots'}
          </button>
        </form>

        {searchError && (
          <div
            role="alert"
            className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900"
          >
            {searchError}
          </div>
        )}

        <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
          {foodSpots.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Real Google Maps Places at LPU ({foodSpots.length})
              </p>
              <ul className="space-y-1.5">
                {foodSpots.map((spot) => (
                  <li
                    key={spot.id}
                    className="p-2.5 bg-white border border-slate-200 rounded-lg flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMarkerKey(`spot:${spot.id}`);
                          setCamera((prev) => ({
                            ...prev,
                            center: { lat: spot.lat, lng: spot.lng },
                          }));
                        }}
                        className="text-left text-xs font-bold text-slate-900 hover:text-emerald-700 hover:underline cursor-pointer"
                      >
                        {spot.title}
                      </button>
                      {spot.formattedAddress && (
                        <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-1">
                          {spot.formattedAddress}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {typeof spot.rating === 'number' && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-amber-700">
                          <Star
                            className="w-3 h-3 fill-amber-500 text-amber-500"
                            aria-hidden="true"
                          />
                          <span>{spot.rating.toFixed(1)}</span>
                        </span>
                      )}
                      {spot.googleMapsUri && (
                        <a
                          href={spot.googleMapsUri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
                        >
                          <span>Maps</span>
                          <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {groundingSummary && (
            <div className="space-y-2 pt-2 border-t border-slate-200">
              {groundingSummary.text && (
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                  {groundingSummary.text}
                </p>
              )}
              {groundingSummary.places.length > 0 && (
                <ul className="space-y-1.5">
                  {groundingSummary.places.map((place) => (
                    <li
                      key={place.uri}
                      className="p-2 bg-white border border-slate-200 rounded-lg"
                    >
                      <a
                        href={place.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline"
                      >
                        <span>{place.title}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {placesStatus === 'loading' && foodSpots.length === 0 && (
            <p className="text-xs text-slate-500">
              Loading real LPU campus landmarks &amp; food spots from Google Maps...
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function CampusMapPanel({
  evaluations,
}: {
  evaluations: BreakEvaluation[];
}) {
  const { session } = useCampusBite();
  const activeLocation =
    CAMPUS_LOCATIONS.find((l) => l.id === session.locationId) ||
    CAMPUS_LOCATIONS[0];

  return (
    <section
      aria-labelledby="campus-map-heading"
      className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <h2
            id="campus-map-heading"
            className="text-xl font-bold text-slate-900 tracking-tight"
          >
            LPU Campus Food Map &amp; Real Places Discovery
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Real Google Maps view of Lovely Professional University around{' '}
            <strong>{activeLocation.name}</strong>, showing LPU landmarks, real nearby
            food places, and CampusBite demo counters.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-900" aria-hidden="true" />
            <span>Your LPU block</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" aria-hidden="true" />
            <span>Fits break</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-600" aria-hidden="true" />
            <span>Tight</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600" aria-hidden="true" />
            <span>Real LPU spot</span>
          </span>
        </div>
      </div>

      {MAPS_API_KEY ? (
        <APIProvider
          apiKey={MAPS_API_KEY}
          libraries={['marker', 'places', 'geometry']}
        >
          <LpuConnectedMapContent evaluations={evaluations} />
        </APIProvider>
      ) : (
        <div className="h-[340px] w-full rounded-xl border border-slate-200 bg-slate-50 flex flex-col items-center justify-center p-6 text-center space-y-2">
          <MapPin className="w-6 h-6 text-slate-400" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-800">
            Google Maps canvas awaiting API key
          </p>
          <p className="text-xs text-slate-500 max-w-sm">
            CampusBite LPU outlet cards above remain fully interactive while the Maps
            JS API key initializes.
          </p>
        </div>
      )}
    </section>
  );
}
