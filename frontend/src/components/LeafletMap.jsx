import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import 'leaflet.heat';

const STATUS_COLORS = {
  PENDING: '#D97706',
  IN_PROGRESS: '#2563EB',
  RESOLVED: '#16A34A',
};

const ASSET_COLOR = '#0D9488';

function createPinIcon(status = 'PENDING', priority = 'MEDIUM', interactive = false) {
  const fill = STATUS_COLORS[status] || '#1E3A5F';
  const isCritical = priority === 'CRITICAL' && status !== 'RESOLVED';
  const ring = isCritical ? '#DC2626' : '#FFFFFF';
  const size = isCritical ? 24 : 20;

  return L.divIcon({
    className: 'iw-leaflet-pin-wrapper',
    html: `<span style="
      display:block;
      width:${size}px;
      height:${size}px;
      border-radius:50%;
      background:${fill};
      border:3px solid ${ring};
      box-shadow:0 2px 6px rgba(15,23,42,0.35);
      cursor:${interactive ? 'grab' : 'pointer'};
    "></span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function createAssetIcon(condition = 'GOOD') {
  const ring = condition === 'CRITICAL' ? '#DC2626' : condition === 'POOR' ? '#EA580C' : '#FFFFFF';
  return L.divIcon({
    className: 'iw-leaflet-asset-wrapper',
    html: `<span style="
      display:block;
      width:16px;
      height:16px;
      border-radius:3px;
      background:${ASSET_COLOR};
      border:2px solid ${ring};
      box-shadow:0 1px 4px rgba(15,23,42,0.3);
    "></span>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function LeafletMap({
  mode = 'view', // 'picker' | 'cluster' | 'single'
  latitude = 28.6139,
  longitude = 77.209,
  zoom = 13,
  markers = [],
  hotspots = [],
  assets = [],
  wards = [],
  showHeatmap = false,
  showAssets = false,
  showWards = false,
  onLocationChange = null,
  onSelectComplaint = null,
  heightClass = 'iw-map-box',
  ariaLabel = 'Interactive infrastructure map',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const heatLayerRef = useRef(null);
  const extraLayerRef = useRef(null);
  const pickerMarkerRef = useRef(null);
  const initialViewRef = useRef({ latitude, longitude, zoom, mode });

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;
    const init = initialViewRef.current;

    const map = L.map(containerRef.current, {
      center: [init.latitude, init.longitude],
      zoom: init.zoom,
      scrollWheelZoom: init.mode !== 'single',
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      heatLayerRef.current = null;
      extraLayerRef.current = null;
      pickerMarkerRef.current = null;
    };
  }, []);

  // Picker & single point mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map || mode === 'cluster') return undefined;

    if (layerGroupRef.current) {
      map.removeLayer(layerGroupRef.current);
      layerGroupRef.current = null;
    }

    const lat = Number.isFinite(Number(latitude)) ? Number(latitude) : 28.6139;
    const lng = Number.isFinite(Number(longitude)) ? Number(longitude) : 77.209;

    if (!pickerMarkerRef.current) {
      const marker = L.marker([lat, lng], {
        draggable: mode === 'picker',
        icon: createPinIcon('IN_PROGRESS', 'MEDIUM', mode === 'picker'),
      }).addTo(map);

      if (mode === 'picker') {
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          onLocationChange?.({
            latitude: Number(pos.lat.toFixed(6)),
            longitude: Number(pos.lng.toFixed(6)),
          });
        });
      }
      pickerMarkerRef.current = marker;
    } else {
      pickerMarkerRef.current.setLatLng([lat, lng]);
    }

    map.setView([lat, lng], map.getZoom());

    if (mode === 'picker') {
      const handleMapClick = (e) => {
        const nextLat = Number(e.latlng.lat.toFixed(6));
        const nextLng = Number(e.latlng.lng.toFixed(6));
        pickerMarkerRef.current?.setLatLng([nextLat, nextLng]);
        onLocationChange?.({ latitude: nextLat, longitude: nextLng });
      };
      map.on('click', handleMapClick);
      return () => {
        map.off('click', handleMapClick);
      };
    }

    return undefined;
  }, [mode, latitude, longitude, onLocationChange]);

  // Multi-marker clustered map mode + overlays
  useEffect(() => {
    const map = mapRef.current;
    if (!map || mode !== 'cluster') return undefined;

    if (pickerMarkerRef.current) {
      map.removeLayer(pickerMarkerRef.current);
      pickerMarkerRef.current = null;
    }
    if (layerGroupRef.current) {
      map.removeLayer(layerGroupRef.current);
      layerGroupRef.current = null;
    }
    if (heatLayerRef.current) {
      map.removeLayer(heatLayerRef.current);
      heatLayerRef.current = null;
    }
    if (extraLayerRef.current) {
      map.removeLayer(extraLayerRef.current);
      extraLayerRef.current = null;
    }

    const clusterGroup = L.markerClusterGroup({
      chunkedLoading: true,
      maxClusterRadius: 48,
    });

    const bounds = [];
    const heatPoints = [];

    for (const item of markers || []) {
      const lat = Number(item.latitude);
      const lng = Number(item.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

      bounds.push([lat, lng]);
      const weight = item.priority === 'CRITICAL' ? 1.0 : item.priority === 'HIGH' ? 0.75 : 0.45;
      heatPoints.push([lat, lng, weight]);

      const marker = L.marker([lat, lng], {
        icon: createPinIcon(item.status, item.priority, false),
      });

      const statusText = String(item.lifecycleStatus || item.status || '').replace(/_/g, ' ');
      const popupContainer = document.createElement('div');
      popupContainer.style.minWidth = '215px';
      popupContainer.innerHTML = `
        <div style="font-family:var(--font-mono);font-size:12px;font-weight:700;color:#1E3A5F;margin-bottom:4px;">
          ${escapeHtml(item.trackingId)}
        </div>
        <div style="font-weight:700;font-size:14px;color:#0F172A;margin-bottom:4px;">
          ${escapeHtml(item.title)}
        </div>
        <div style="font-size:12px;color:#475569;margin-bottom:6px;">
          ${escapeHtml(item.category?.name || '')} &bull; ${escapeHtml(item.city || '')}
        </div>
        <div style="font-size:12px;margin-bottom:8px;">
          <strong>Status:</strong> ${escapeHtml(statusText)} &bull; <strong>Priority:</strong> ${escapeHtml(item.priority)}
        </div>
      `;

      if (onSelectComplaint) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'View Complaint Details';
        btn.className = 'iw-btn iw-btn--primary iw-btn--sm';
        btn.style.width = '100%';
        btn.addEventListener('click', () => onSelectComplaint(item));
        popupContainer.appendChild(btn);
      }

      marker.bindPopup(popupContainer);
      clusterGroup.addLayer(marker);
    }

    map.addLayer(clusterGroup);
    layerGroupRef.current = clusterGroup;

    // Optional Heatmap layer (uses hotspots or marker coordinates)
    if (showHeatmap && typeof L.heatLayer === 'function') {
      const pts =
        hotspots?.length > 0
          ? hotspots.map((h) => [Number(h.latitude), Number(h.longitude), Number(h.intensity || 0.7)])
          : heatPoints;
      if (pts.length > 0) {
        heatLayerRef.current = L.heatLayer(pts, { radius: 28, blur: 18, maxZoom: 16 }).addTo(map);
      }
    }

    // Optional Infrastructure Assets & Ward Boundaries layer
    if (showAssets || showWards) {
      const extras = L.layerGroup();

      if (showWards) {
        for (const w of wards || []) {
          if (Number.isFinite(Number(w.centerLat)) && Number.isFinite(Number(w.centerLng))) {
            L.circle([w.centerLat, w.centerLng], {
              radius: w.radiusMeters || 1500,
              color: '#1E3A5F',
              weight: 1.5,
              fillOpacity: 0.05,
            })
              .bindPopup(`<strong>${escapeHtml(w.name)}</strong><br/>Code: ${escapeHtml(w.code)}`)
              .addTo(extras);
          }
        }
      }

      if (showAssets) {
        for (const a of assets || []) {
          if (!Number.isFinite(Number(a.latitude)) || !Number.isFinite(Number(a.longitude))) continue;
          bounds.push([a.latitude, a.longitude]);
          L.marker([a.latitude, a.longitude], { icon: createAssetIcon(a.condition) })
            .bindPopup(
              `<strong>${escapeHtml(a.assetCode)}</strong><br/>${escapeHtml(a.name)}<br/>Category: ${escapeHtml(a.category)}<br/>Condition: ${escapeHtml(a.condition)}`
            )
            .addTo(extras);
        }
      }

      extras.addTo(map);
      extraLayerRef.current = extras;
    }

    if (bounds.length > 0) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    }

    return undefined;
  }, [mode, markers, hotspots, assets, wards, showHeatmap, showAssets, showWards, onSelectComplaint]);

  return (
    <div
      ref={containerRef}
      className={heightClass}
      role="region"
      aria-label={ariaLabel}
    />
  );
}
