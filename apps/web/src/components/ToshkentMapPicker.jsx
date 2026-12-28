'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { MapPin, Navigation, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';

const TOSHKENT_CENTER = { lat: 41.311081, lng: 69.279737 };

const QUICK_DISTRICTS = [
  { label: 'Chilonzor', lat: 41.2858, lng: 69.2041 },
  { label: 'Yunusobod', lat: 41.3645, lng: 69.2869 },
  { label: 'Mirzo Ulug‘bek', lat: 41.3385, lng: 69.3342 },
  { label: 'Yakkasaroy', lat: 41.2839, lng: 69.2571 },
  { label: 'Shayxontohur', lat: 41.3266, lng: 69.2435 },
  { label: 'Sergeli', lat: 41.2248, lng: 69.2229 },
];

let leafletPromise = null;

function loadLeaflet() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.L) return Promise.resolve(window.L);
  if (leafletPromise) return leafletPromise;

  leafletPromise = new Promise((resolve, reject) => {
    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    const existing = document.getElementById('leaflet-js');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.L), { once: true });
      existing.addEventListener('error', reject, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.id = 'leaflet-js';
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.onload = () => resolve(window.L);
    script.onerror = () => reject(new Error('Failed to load map library'));
    document.head.appendChild(script);
  });

  return leafletPromise;
}

export function ToshkentMapPicker({
  address,
  onAddressChange,
  coordinates,
  onCoordinatesChange,
  lang = 'uz',
  error = null,
}) {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const geocodeAbortRef = useRef(null);

  const [mapReady, setMapReady] = useState(false);
  const [mapInteractive, setMapInteractive] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geoStatus, setGeoStatus] = useState(null); // null | 'success' | 'error'
  const [geoMessage, setGeoMessage] = useState(null);

  const reverseGeocode = useCallback(
    async (lat, lng, fallbackLabel) => {
      if (geocodeAbortRef.current) geocodeAbortRef.current.abort();
      const controller = new AbortController();
      geocodeAbortRef.current = controller;
      const timer = setTimeout(() => controller.abort(), 4500);

      setGeocoding(true);
      setGeoMessage(null);

      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=${lang === 'ru' ? 'ru' : 'uz'}`,
          {
            headers: { Accept: 'application/json' },
            signal: controller.signal,
          }
        );
        if (!res.ok) throw new Error('Reverse geocode unavailable');
        const data = await res.json();
        const a = data.address || {};
        const compact = [
          a.city || a.town || a.county || 'Toshkent',
          a.suburb || a.city_district || a.neighbourhood,
          a.road,
          a.house_number,
        ]
          .filter(Boolean)
          .join(', ');
        const formatted = compact || data.display_name?.split(',').slice(0, 4).join(', ');
        if (formatted) onAddressChange(formatted);
      } catch {
        // Keep the instant readable coordinate/district label we already wrote
        if (fallbackLabel) onAddressChange(fallbackLabel);
      } finally {
        clearTimeout(timer);
        setGeocoding(false);
      }
    },
    [lang, onAddressChange]
  );

  const updatePin = useCallback(
    (lat, lng, districtLabel = null) => {
      const next = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
      const instantFallback = districtLabel
        ? `Toshkent, ${districtLabel} (${next.lat.toFixed(4)}, ${next.lng.toFixed(4)})`
        : `Toshkent (${next.lat.toFixed(4)}, ${next.lng.toFixed(4)})`;

      // IMMEDIATELY populate both coordinates and readable address so checkout never feels stuck
      onCoordinatesChange(next);
      onAddressChange(instantFallback);

      if (markerRef.current) markerRef.current.setLatLng([next.lat, next.lng]);
      if (mapRef.current) {
        mapRef.current.setView([next.lat, next.lng], Math.max(mapRef.current.getZoom(), 14), {
          animate: true,
        });
      }

      reverseGeocode(next.lat, next.lng, instantFallback);
    },
    [onCoordinatesChange, onAddressChange, reverseGeocode]
  );

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    let cancelled = false;
    const initLat = coordinates?.lat || TOSHKENT_CENTER.lat;
    const initLng = coordinates?.lng || TOSHKENT_CENTER.lng;

    loadLeaflet()
      .then((L) => {
        if (cancelled || !mapContainerRef.current || mapRef.current) return;

        const isTouch = Boolean(L.Browser.mobile || L.Browser.touch);
        const map = L.map(mapContainerRef.current, {
          center: [initLat, initLng],
          zoom: 12,
          zoomControl: true,
          scrollWheelZoom: false,
          dragging: !isTouch,
          tap: false,
          attributionControl: false,
        });

        L.tileLayer(
          'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
          { maxZoom: 19 }
        ).addTo(map);

        const pinIcon = L.divIcon({
          className: 'asl-map-pin',
          html: `<div style="width:22px;height:22px;border-radius:999px;background:#C8B9A6;border:3px solid #0B0C0E;box-shadow:0 0 0 6px rgba(200,185,166,0.25),0 8px 18px rgba(0,0,0,0.65);"></div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        });

        const marker = L.marker([initLat, initLng], {
          draggable: true,
          icon: pinIcon,
        }).addTo(map);

        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          updatePin(pos.lat, pos.lng);
        });

        map.on('click', (e) => {
          updatePin(e.latlng.lat, e.latlng.lng);
        });

        mapRef.current = map;
        markerRef.current = marker;
        setMapReady(true);

        setTimeout(() => map.invalidateSize(), 120);
      })
      .catch(() => {
        setGeoMessage(
          lang === 'ru'
            ? 'Выберите район ниже или введите адрес вручную.'
            : 'Quyidan tuman tanlang yoki manzilni qo‘lda kiriting.'
        );
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      if (geocodeAbortRef.current) geocodeAbortRef.current.abort();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
  }, []);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setGeoStatus('error');
      setGeoMessage(
        lang === 'ru'
          ? 'Геолокация не поддерживается. Откройте в Safari/Chrome или выберите район ниже.'
          : 'Geolokatsiya qo‘llab-quvvatlanmaydi. Safari/Chrome da oching yoki quyidan tuman tanlang.'
      );
      return;
    }

    setLocating(true);
    setGeoStatus(null);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setGeoStatus('success');
        setGeoMessage(
          lang === 'ru'
            ? 'Текущее местоположение определено и добавлено.'
            : 'Hozirgi joylashuvingiz aniqlandi va manzilga yozildi.'
        );
        updatePin(pos.coords.latitude, pos.coords.longitude);
      },
      () => {
        setLocating(false);
        setGeoStatus('error');
        setGeoMessage(
          lang === 'ru'
            ? 'Не удалось получить геолокацию. Если вы открыли сайт через Instagram/Telegram, разрешите доступ к геопозиции в настройках или выберите точку на карте.'
            : 'Joylashuvni aniqlab bo‘lmadi. Agar saytni Instagram/Telegram ichida ochgan bo‘lsangiz, geolokatsiyaga ruxsat bering yoki xaritadan nuqta tanlang.'
        );
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  };

  const toggleMapPan = () => {
    const next = !mapInteractive;
    setMapInteractive(next);
    if (mapRef.current) {
      if (next) mapRef.current.dragging.enable();
      else mapRef.current.dragging.disable();
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="space-y-2">
        <label className="text-[11px] font-semibold uppercase tracking-[0.14em] text-offwhite flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-stone" />
          {lang === 'ru' ? 'Адрес доставки *' : 'Yetkazib berish manzili *'}
        </label>

        {/* Prominent, high-contrast "Hozirgi joylashuv" button */}
        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={locating}
          className="w-full min-h-[44px] px-4 rounded-xl bg-ctaBg text-ctaText border border-stone/60 hover:border-stone active:scale-[0.99] text-xs font-semibold flex items-center justify-center gap-2 transition-all shadow-sm disabled:opacity-60"
        >
          {locating ? (
            <>
              <Loader2 className="w-4 h-4 text-[#C5A059] animate-spin shrink-0" />
              <span>{lang === 'ru' ? 'Определяем местоположение...' : 'Joylashuv aniqlanmoqda...'}</span>
            </>
          ) : geoStatus === 'success' ? (
            <>
              <CheckCircle2 className="w-4 h-4 text-[#C5A059] shrink-0" />
              <span>{lang === 'ru' ? 'Местоположение обновить' : 'Joylashuv aniqlandi (yangilash)'}</span>
            </>
          ) : (
            <>
              <Navigation className="w-4 h-4 text-[#C5A059] shrink-0" />
              <span>{lang === 'ru' ? 'Определить текущее местоположение' : 'Hozirgi joylashuvni aniqlash'}</span>
            </>
          )}
        </button>
      </div>

      {/* Mandatory Manual Street / Apartment Input */}
      <div className="relative">
        <input
          required
          type="text"
          value={address}
          onChange={(e) => onAddressChange(e.target.value)}
          placeholder={
            lang === 'ru'
              ? 'Район, улица, дом, квартира (обязательно)'
              : 'Tuman, ko‘cha, uy, xonadon (majburiy)'
          }
          className={`w-full h-11 px-3.5 pr-9 rounded-xl bg-charcoal border text-sm text-offwhite placeholder:text-mist/35 focus:outline-none focus:border-stone ${
            error ? 'border-red-500/70' : 'border-slateBorder'
          }`}
        />
        {geocoding && (
          <Loader2 className="w-4 h-4 text-stone animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
        )}
      </div>

      {/* 1-Tap Quick Toshkent District Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {QUICK_DISTRICTS.map((d) => (
          <button
            key={d.label}
            type="button"
            onClick={() => updatePin(d.lat, d.lng, d.label)}
            className="px-2.5 py-1 rounded-full bg-charcoal border border-slateBorder text-[10px] text-mist/75 hover:text-offwhite hover:border-stone/60 whitespace-nowrap transition-colors"
          >
            {d.label}
          </button>
        ))}
      </div>

      {/* Always-Ready Toshkent Map (prevents vertical swipe hijack on mobile WebView) */}
      <div className="asl-dark-map relative rounded-xl overflow-hidden border border-slateBorder bg-charcoal">
        <div
          ref={mapContainerRef}
          className="w-full h-44 sm:h-48 z-0"
          style={{ touchAction: mapInteractive ? 'none' : 'pan-y' }}
        />
        <button
          type="button"
          onClick={toggleMapPan}
          className="md:hidden absolute top-2 right-2 z-[400] px-2.5 py-1 rounded-lg bg-charcoal/95 border border-slateBorder text-[10px] font-semibold text-offwhite shadow-sm"
        >
          {mapInteractive
            ? lang === 'ru'
              ? 'Готово'
              : 'Tayyor'
            : lang === 'ru'
            ? 'Двигать карту'
            : 'Xaritani surish'}
        </button>
        {!mapReady && !geoMessage && (
          <div className="absolute inset-0 bg-charcoal/80 flex items-center justify-center text-xs text-mist/60 gap-2 pointer-events-none">
            <Loader2 className="w-4 h-4 animate-spin text-stone" />
            <span>{lang === 'ru' ? 'Загрузка карты...' : 'Xarita yuklanmoqda...'}</span>
          </div>
        )}
        <div className="px-3 py-1.5 bg-obsidian/90 border-t border-slateBorder flex items-center justify-between text-[10px] text-mist/55">
          <span>
            {lang === 'ru'
              ? 'Нажмите на карту или перетащите маркер'
              : 'Xaritaga bosing yoki belgini suring'}
          </span>
          {coordinates?.lat && (
            <span className="font-mono text-stone tabular-nums">
              {coordinates.lat.toFixed(4)}, {coordinates.lng.toFixed(4)}
            </span>
          )}
        </div>
      </div>

      {geoMessage && (
        <div
          className={`flex items-start gap-2 text-[11px] px-3 py-2 rounded-lg border ${
            geoStatus === 'success'
              ? 'bg-goldSoft border-stone/45 text-offwhite'
              : 'bg-red-500/10 border-red-500/35 text-red-700 dark:text-red-300'
          }`}
        >
          {geoStatus === 'success' ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-[#A8843E] shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
          )}
          <span>{geoMessage}</span>
        </div>
      )}
      {error && (
        <p className="text-xs text-red-300 bg-red-950/40 border border-red-900/50 rounded-lg px-3 py-1.5">
          {error}
        </p>
      )}
    </div>
  );
}
