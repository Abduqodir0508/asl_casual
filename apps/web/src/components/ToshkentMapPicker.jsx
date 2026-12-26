'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { MapPin, Navigation, Loader2 } from 'lucide-react';

const TOSHKENT_CENTER = { lat: 41.311081, lng: 69.279737 };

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

    const script = document.createElement('script');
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

  const [mapOpen, setMapOpen] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geoMessage, setGeoMessage] = useState(null);

  const reverseGeocode = useCallback(
    async (lat, lng) => {
      setGeocoding(true);
      setGeoMessage(null);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=${lang === 'ru' ? 'ru' : 'uz'}`,
          { headers: { Accept: 'application/json' } }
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
        onAddressChange(`${lat.toFixed(5)}, ${lng.toFixed(5)} (Toshkent)`);
      } finally {
        setGeocoding(false);
      }
    },
    [lang, onAddressChange]
  );

  const updatePin = useCallback(
    (lat, lng, shouldGeocode = true) => {
      const next = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
      onCoordinatesChange(next);
      if (markerRef.current) markerRef.current.setLatLng([next.lat, next.lng]);
      if (mapRef.current) mapRef.current.setView([next.lat, next.lng], Math.max(mapRef.current.getZoom(), 14), { animate: true });
      if (shouldGeocode) reverseGeocode(next.lat, next.lng);
    },
    [onCoordinatesChange, reverseGeocode]
  );

  useEffect(() => {
    if (!mapOpen || !mapContainerRef.current || mapRef.current) return;

    let cancelled = false;
    const initLat = coordinates?.lat || TOSHKENT_CENTER.lat;
    const initLng = coordinates?.lng || TOSHKENT_CENTER.lng;

    loadLeaflet()
      .then((L) => {
        if (cancelled || !mapContainerRef.current || mapRef.current) return;

        const map = L.map(mapContainerRef.current, {
          center: [initLat, initLng],
          zoom: 12,
          zoomControl: true,
          attributionControl: false,
        });

        L.tileLayer(
          'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
          { maxZoom: 19 }
        ).addTo(map);

        const pinIcon = L.divIcon({
          className: 'asl-map-pin',
          html: `<div style="width:22px;height:22px;border-radius:999px;background:#C8B9A6;border:3px solid #0B0C0E;box-shadow:0 0 0 6px rgba(200,185,166,0.22),0 8px 18px rgba(0,0,0,0.65);"></div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        });

        const marker = L.marker([initLat, initLng], {
          draggable: true,
          icon: pinIcon,
        }).addTo(map);

        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          updatePin(pos.lat, pos.lng, true);
        });

        map.on('click', (e) => {
          updatePin(e.latlng.lat, e.latlng.lng, true);
        });

        mapRef.current = map;
        markerRef.current = marker;
        setMapReady(true);

        setTimeout(() => map.invalidateSize(), 180);
      })
      .catch(() => {
        setGeoMessage(
          lang === 'ru'
            ? 'Карта недоступна, введите адрес вручную.'
            : 'Xarita yuklanmadi, manzilni qo‘lda kiriting.'
        );
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapOpen]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
  }, []);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setGeoMessage(
        lang === 'ru'
          ? 'Геолокация не поддерживается браузером.'
          : 'Brauzeringiz joylashuvni qo‘llab-quvvatlamaydi.'
      );
      return;
    }

    setLocating(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setMapOpen(true);
        updatePin(pos.coords.latitude, pos.coords.longitude, true);
      },
      () => {
        setLocating(false);
        setGeoMessage(
          lang === 'ru'
            ? 'Разрешите доступ к геолокации или выберите точку на карте.'
            : 'Joylashuvga ruxsat bering yoki xaritadan nuqta tanlang.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[11px] font-semibold uppercase tracking-[0.14em] text-offwhite flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-stone" />
          {lang === 'ru' ? 'Адрес доставки *' : 'Yetkazib berish manzili *'}
        </label>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={locating}
            className="h-7 px-2.5 rounded-lg bg-charcoal border border-slateBorder text-[10px] text-stone hover:border-stone/60 flex items-center gap-1 transition-colors disabled:opacity-50"
          >
            {locating ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Navigation className="w-3 h-3" />
            )}
            <span>{lang === 'ru' ? 'Моё местоположение' : 'Hozirgi joylashuv'}</span>
          </button>
          <button
            type="button"
            onClick={() => setMapOpen((v) => !v)}
            className="h-7 px-2.5 rounded-lg bg-charcoal border border-slateBorder text-[10px] text-mist hover:text-offwhite transition-colors"
          >
            {mapOpen
              ? lang === 'ru'
                ? 'Скрыть карту'
                : 'Yashirish'
              : lang === 'ru'
              ? 'Выбрать на карте'
              : 'Kartadan tanlash'}
          </button>
        </div>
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

      {/* Interactive Dark Toshkent Map */}
      {mapOpen && (
        <div className="relative rounded-xl overflow-hidden border border-slateBorder bg-[#0D0F12]">
          <div
            ref={mapContainerRef}
            className="w-full h-44 sm:h-48 z-0"
          />
          {!mapReady && !geoMessage && (
            <div className="absolute inset-0 bg-charcoal/85 flex items-center justify-center text-xs text-mist/60 gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-stone" />
              <span>{lang === 'ru' ? 'Загрузка карты Ташкента...' : 'Toshkent xaritasi yuklanmoqda...'}</span>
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
      )}

      {geoMessage && (
        <p className="text-[11px] text-mist/55">{geoMessage}</p>
      )}
      {error && (
        <p className="text-xs text-red-300 bg-red-950/40 border border-red-900/50 rounded-lg px-3 py-1.5">
          {error}
        </p>
      )}
    </div>
  );
}
