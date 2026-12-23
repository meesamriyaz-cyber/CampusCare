import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  useMap,
} from '@vis.gl/react-google-maps';

const MAPS_API_KEY = String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

function statusHex(status) {
  if (status === 'delayed') return '#B44318';
  if (status === 'completed') return '#0F766E';
  if (status === 'parked') return '#475569';
  return '#143C33';
}

function statusLabel(status, delayMinutes) {
  if (status === 'delayed') {
    return delayMinutes > 0 ? `Delayed +${delayMinutes}m` : 'Delayed';
  }
  if (status === 'completed') return 'Arrived';
  if (status === 'parked') return 'Parked';
  return 'On route';
}

function formatPingTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function RoutePolylines({ buses, selectedBusId, primaryColor }) {
  const map = useMap();
  const polylinesRef = useRef([]);
  const routeKey = useMemo(
    () =>
      buses
        .map(
          (b) =>
            `${b.id}:${b.status}:${(b.stops || [])
              .map((s) => `${s.lat},${s.lng}`)
              .join('|')}`
        )
        .join(';'),
    [buses]
  );

  useEffect(() => {
    if (!map || !window.google?.maps?.Polyline) return;

    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    buses.forEach((bus) => {
      const path = (bus.stops || [])
        .filter((s) => Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lng)))
        .map((s) => ({ lat: Number(s.lat), lng: Number(s.lng) }));
      if (path.length < 2) return;
      const isSelected = bus.id === selectedBusId;
      const line = new window.google.maps.Polyline({
        path,
        map,
        geodesic: true,
        strokeColor:
          bus.status === 'delayed' ? '#B44318' : primaryColor || '#143C33',
        strokeOpacity: isSelected ? 0.92 : 0.38,
        strokeWeight: isSelected ? 4 : 2.5,
      });
      polylinesRef.current.push(line);
    });

    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [map, routeKey, selectedBusId, primaryColor, buses]);

  return null;
}

function MapCameraFocus({ selectedBus, schoolCenter }) {
  const map = useMap();
  const targetKey = selectedBus
    ? `${selectedBus.id}:${selectedBus.currentLat}:${selectedBus.currentLng}`
    : `center:${schoolCenter?.lat}:${schoolCenter?.lng}`;

  useEffect(() => {
    if (!map) return;
    if (
      selectedBus &&
      Number.isFinite(Number(selectedBus.currentLat)) &&
      Number.isFinite(Number(selectedBus.currentLng))
    ) {
      map.panTo({
        lat: Number(selectedBus.currentLat),
        lng: Number(selectedBus.currentLng),
      });
      return;
    }
    if (
      schoolCenter &&
      Number.isFinite(Number(schoolCenter.lat)) &&
      Number.isFinite(Number(schoolCenter.lng))
    ) {
      map.panTo({ lat: Number(schoolCenter.lat), lng: Number(schoolCenter.lng) });
    }
  }, [map, targetKey, selectedBus, schoolCenter]);

  return null;
}

export function TransportMap({
  buses = [],
  selectedBusId = '',
  onSelectBus,
  schoolCenter,
  schoolName = 'School Campus',
  primaryColor = '#143C33',
}) {
  const [infoBusId, setInfoBusId] = useState('');
  const selectedBus = buses.find((b) => b.id === selectedBusId) || buses[0] || null;
  const infoBus = buses.find((b) => b.id === infoBusId) || null;
  const centerLat = Number(schoolCenter?.lat) || 34.0695;
  const centerLng = Number(schoolCenter?.lng) || 74.8206;

  if (!MAPS_API_KEY) {
    return (
      <div className="h-[380px] md:h-[460px] w-full rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-lg flex flex-col justify-between">
        <div>
          <span className="font-mono text-mono-sm text-light-on-surface-variant">
            LIVE ROUTE CORRIDOR VIEW
          </span>
          <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface mt-1">
            {selectedBus ? `${selectedBus.busCode} · ${selectedBus.routeName}` : schoolName}
          </h3>
          <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
            Add <code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code> when building to display interactive Google Maps tiles.
          </p>
        </div>

        {selectedBus && (
          <div className="flex flex-col gap-gutter-sm overflow-y-auto my-gutter-md pr-1">
            {(selectedBus.stops || []).map((stop, idx) => {
              const reached = idx <= Number(selectedBus.activeStopIndex || 0);
              return (
                <div key={stop.id} className="flex items-center gap-gutter-sm">
                  <span
                    className={`w-3 h-3 rounded-full shrink-0 ${
                      reached ? 'bg-light-primary' : 'bg-light-outline-variant'
                    }`}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                      {stop.name}
                    </p>
                    <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                      {stop.scheduledTime} · {Number(stop.lat).toFixed(4)}, {Number(stop.lng).toFixed(4)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="font-mono text-mono-sm text-light-on-surface-variant flex items-center justify-between gap-gutter-sm border-t border-light-outline-variant pt-gutter-sm">
          <span>
            {selectedBus
              ? `Last ping: ${Number(selectedBus.currentLat).toFixed(4)}, ${Number(selectedBus.currentLng).toFixed(4)}`
              : `${centerLat.toFixed(4)}, ${centerLng.toFixed(4)}`}
          </span>
          <span>{formatPingTime(selectedBus?.lastUpdatedIso)}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[380px] md:h-[460px] w-full rounded-xl overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container">
      <APIProvider apiKey={MAPS_API_KEY} language="en" region="IN">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={ATTRIBUTION_IDS}
          defaultCenter={{ lat: centerLat, lng: centerLng }}
          defaultZoom={12}
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={false}
          className="w-full h-full"
          style={{ width: '100%', height: '100%' }}
        >
          <MapCameraFocus selectedBus={selectedBus} schoolCenter={schoolCenter} />
          <RoutePolylines
            buses={buses}
            selectedBusId={selectedBus?.id || ''}
            primaryColor={primaryColor}
          />

          {/* Campus Hub Marker */}
          <AdvancedMarker
            position={{ lat: centerLat, lng: centerLng }}
            title={schoolName}
          >
            <div
              className="px-2.5 py-1 rounded-full text-white font-mono text-[11px] font-semibold shadow-md border-2 border-white whitespace-nowrap flex items-center gap-1"
              style={{ backgroundColor: primaryColor || '#143C33' }}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                school
              </span>
              <span>Campus</span>
            </div>
          </AdvancedMarker>

          {/* Stops for selected bus */}
          {selectedBus &&
            (selectedBus.stops || []).slice(0, -1).map((stop, idx) => (
              <AdvancedMarker
                key={stop.id}
                position={{ lat: Number(stop.lat), lng: Number(stop.lng) }}
                title={`${stop.name} (${stop.scheduledTime})`}
              >
                <div className="w-6 h-6 rounded-full bg-white text-[#143C33] border-2 border-[#143C33] font-mono text-[10px] font-bold flex items-center justify-center shadow">
                  {idx + 1}
                </div>
              </AdvancedMarker>
            ))}

          {/* Live Bus Markers */}
          {buses.map((bus) => {
            const isSelected = bus.id === selectedBus?.id;
            const color = statusHex(bus.status);
            return (
              <AdvancedMarker
                key={bus.id}
                position={{
                  lat: Number(bus.currentLat),
                  lng: Number(bus.currentLng),
                }}
                title={`${bus.busCode} · ${bus.routeName}`}
                zIndex={isSelected ? 40 : 20}
                onClick={() => {
                  onSelectBus?.(bus.id);
                  setInfoBusId(bus.id);
                }}
              >
                <div
                  className={`px-2 py-1 rounded-full text-white font-mono text-[11px] font-semibold shadow-lg border-2 whitespace-nowrap flex items-center gap-1 cursor-pointer transition-transform ${
                    isSelected ? 'scale-110 border-white ring-2 ring-black/20' : 'border-white/90'
                  }`}
                  style={{ backgroundColor: color }}
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    directions_bus
                  </span>
                  <span>{bus.busCode}</span>
                </div>
              </AdvancedMarker>
            );
          })}

          {infoBus && (
            <InfoWindow
              position={{
                lat: Number(infoBus.currentLat),
                lng: Number(infoBus.currentLng),
              }}
              onCloseClick={() => setInfoBusId('')}
              pixelOffset={[0, -32]}
            >
              <div className="min-w-[190px] text-[#1A1C1A] font-sans flex flex-col gap-1 p-0.5">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-sm">{infoBus.busCode}</strong>
                  <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#E7E3D8]">
                    {statusLabel(infoBus.status, infoBus.delayMinutes)}
                  </span>
                </div>
                <div className="text-xs font-medium">{infoBus.routeName}</div>
                <div className="text-[11px] text-[#4B4E4A]">
                  Driver: {infoBus.driverName}
                </div>
                <div className="text-[11px] text-[#4B4E4A]">
                  Next: {infoBus.nextStop} · ETA {infoBus.etaMinutes || 0} min
                </div>
                <div className="text-[10px] font-mono text-[#6B6E68]">
                  {infoBus.speedKmh || 0} km/h · Updated {formatPingTime(infoBus.lastUpdatedIso)}
                </div>
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      </APIProvider>
    </div>
  );
}
