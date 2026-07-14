/**
 * Map module — Leaflet map initialization, marker clusters, popups,
 * heatmap toggle, satellite overlay, and "Near Me" geolocation.
 */

import { CONFIG, getCategoryColor } from './config.js';
import { formatDate, escapeHtml } from './utils.js';

let map = null;
let markerClusterGroup = null;
let heatLayer = null;
let satelliteLayer = null;
let userCircle = null;
let allMarkers = [];
let heatmapEnabled = false;
let satelliteEnabled = false;
let currentEvents = [];

/**
 * Initialize the Leaflet map on the given container element.
 * @param {string|HTMLElement} container - Map container element or ID
 * @param {object} initialView - { lat, lng, zoom } from URL or defaults
 * @param {Function} onMoveEnd - Callback when map pan/zoom ends (for URL sync)
 */
function initMap(container, initialView = null, onMoveEnd = null) {
  const view = initialView || {
    lat: CONFIG.MAP.DEFAULT_CENTER[0],
    lng: CONFIG.MAP.DEFAULT_CENTER[1],
    zoom: CONFIG.MAP.DEFAULT_ZOOM,
  };

  map = L.map(container, {
    center: [view.lat, view.lng],
    zoom: view.zoom,
    minZoom: CONFIG.MAP.MIN_ZOOM,
    maxZoom: CONFIG.MAP.MAX_ZOOM,
    zoomControl: true,
    attributionControl: true,
  });

  // Add OpenStreetMap tile layer
  L.tileLayer(CONFIG.MAP.TILE_URL, {
    attribution: CONFIG.MAP.TILE_ATTRIBUTION,
    maxZoom: CONFIG.MAP.MAX_ZOOM,
    minZoom: CONFIG.MAP.MIN_ZOOM,
  }).addTo(map);

  // Initialize marker cluster group
  markerClusterGroup = L.markerClusterGroup({
    maxClusterRadius: 50,
    spiderfyOnMaxZoom: true,
    showCoverageOnHover: false,
    zoomToBoundsOnClick: true,
    disableClusteringAtZoom: 17,
  });
  map.addLayer(markerClusterGroup);

  // Add scale control
  L.control.scale({ imperial: false }).addTo(map);

  // Map moveend event for URL sync
  if (onMoveEnd) {
    map.on('moveend', () => {
      const center = map.getCenter();
      onMoveEnd({
        lat: center.lat,
        lng: center.lng,
        zoom: map.getZoom(),
      });
    });
  }

  // Fix map rendering when container becomes visible
  setTimeout(() => map.invalidateSize(), 100);

  return map;
}

/**
 * Create a Leaflet circle marker for an event.
 * @param {object} event - Event object
 * @returns {L.circleMarker}
 */
function createMarker(event) {
  if (!event.coordinates || event.coordinates.length < 2) return null;

  const color = getCategoryColor(event.category);
  const marker = L.circleMarker(event.coordinates, {
    radius: 8,
    fillColor: color,
    color: '#ffffff',
    weight: 2,
    opacity: 1,
    fillOpacity: 0.8,
  });

  // Build popup content
  const popupContent = buildPopupContent(event);
  marker.bindPopup(popupContent, {
    maxWidth: 350,
    className: 'event-popup',
  });

  // Store event data on marker
  marker.eventData = event;
  return marker;
}

/**
 * Build HTML content for a marker popup.
 * @param {object} event - Event object
 * @returns {string} HTML string
 */
function buildPopupContent(event) {
  const color = getCategoryColor(event.category);
  const categoryBadge = `<span class="category-badge" style="background:${color}20;color:${color};border:1px solid ${color}">${escapeHtml(event.category)}</span>`;

  const sourcesHtml = (event.sources || [])
    .map((s) => `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener" class="source-link">${escapeHtml(s.id)}</a>`)
    .join(', ');

  const coordStr = event.coordinates
    ? `${event.coordinates[0].toFixed(4)}, ${event.coordinates[1].toFixed(4)}`
    : 'N/A';

  return `
    <div class="popup-content">
      <h3 class="popup-title">${escapeHtml(event.title)}</h3>
      <div class="popup-meta">
        ${categoryBadge}
        <span class="popup-date">${formatDate(event.date)}</span>
      </div>
      <div class="popup-detail">
        <strong>Coordinates:</strong> ${coordStr}
      </div>
      ${event.description ? `<div class="popup-detail"><strong>Description:</strong> ${escapeHtml(event.description)}</div>` : ''}
      <div class="popup-detail">
        <strong>Sources:</strong> ${sourcesHtml || 'None'}
      </div>
      <div class="popup-footer">
        <a href="${escapeHtml(event.link)}" target="_blank" rel="noopener" class="popup-link">View on EONET →</a>
      </div>
    </div>
  `;
}

/**
 * Update map markers with a new set of events.
 * @param {Array} events - Filtered array of event objects
 */
function updateMarkers(events) {
  currentEvents = events;

  // Clear existing markers
  markerClusterGroup.clearLayers();
  allMarkers = [];

  // Filter out events without valid coordinates
  const validEvents = events.filter((e) => e.coordinates && e.coordinates.length >= 2);

  for (const event of validEvents) {
    const marker = createMarker(event);
    if (marker) {
      markerClusterGroup.addLayer(marker);
      allMarkers.push(marker);
    }
  }

  // Update heatmap if enabled
  if (heatmapEnabled) {
    updateHeatmap(validEvents);
  }
}

/**
 * Update the heatmap layer with event coordinates.
 * @param {Array} events
 */
function updateHeatmap(events) {
  if (heatLayer) {
    map.removeLayer(heatLayer);
    heatLayer = null;
  }

  const heatData = events
    .filter((e) => e.coordinates)
    .map((e) => [e.coordinates[0], e.coordinates[1], 0.5]); // lat, lng, intensity

  if (heatData.length > 0) {
    heatLayer = L.heatLayer(heatData, {
      radius: 25,
      blur: 15,
      maxZoom: 10,
      max: 1.0,
      gradient: { 0.4: 'blue', 0.6: 'cyan', 0.7: 'lime', 0.8: 'yellow', 1.0: 'red' },
    });
    map.addLayer(heatLayer);
  }
}

/**
 * Toggle the heatmap overlay on/off.
 * @param {boolean} enabled
 */
function toggleHeatmap(enabled) {
  heatmapEnabled = enabled;
  if (enabled) {
    updateHeatmap(currentEvents);
  } else if (heatLayer) {
    map.removeLayer(heatLayer);
    heatLayer = null;
  }
}

/**
 * Toggle the NASA satellite WMS overlay on/off.
 * @param {boolean} enabled
 */
function toggleSatellite(enabled) {
  satelliteEnabled = enabled;
  if (enabled && !satelliteLayer) {
    satelliteLayer = L.tileLayer.wms(CONFIG.MAP.SATELLITE_WMS_URL, {
      layers: CONFIG.MAP.SATELLITE_LAYER,
      format: 'image/jpeg',
      transparent: false,
      attribution: 'NASA GIBS',
      maxZoom: 10,
    });
    map.addLayer(satelliteLayer);
  } else if (!enabled && satelliteLayer) {
    map.removeLayer(satelliteLayer);
    satelliteLayer = null;
  }
}

/**
 * Handle "Near Me" geolocation: center map on user position, show radius circle.
 * @param {GeolocationPosition} position
 * @param {number} radiusKm - Search radius in km
 * @returns {Array} Events within the radius
 */
function handleNearMe(position, radiusKm) {
  const { latitude: lat, longitude: lng } = position.coords;

  // Center map on user location
  map.setView([lat, lng], 7);

  // Remove existing circle
  if (userCircle) {
    map.removeLayer(userCircle);
  }

  // Add circle showing search radius
  userCircle = L.circle([lat, lng], {
    radius: radiusKm * 1000, // Convert km to meters
    color: '#2563EB',
    fillColor: '#3B82F6',
    fillOpacity: 0.1,
    weight: 2,
    dashArray: '5, 10',
  }).addTo(map);

  return { lat, lng };
}

/**
 * Clear the "Near Me" circle from the map.
 */
function clearNearMe() {
  if (userCircle) {
    map.removeLayer(userCircle);
    userCircle = null;
  }
}

/**
 * Get the current map bounds as a geoJSON polygon.
 * @returns {Array|null} [[lat, lng], ...] bounds
 */
function getMapBounds() {
  if (!map) return null;
  const bounds = map.getBounds();
  return [
    [bounds.getSouthWest().lat, bounds.getSouthWest().lng],
    [bounds.getNorthEast().lat, bounds.getNorthEast().lng],
  ];
}

/**
 * Invalidate map size (call when container visibility changes).
 */
function invalidateSize() {
  if (map) setTimeout(() => map.invalidateSize(), 200);
}

export {
  initMap,
  updateMarkers,
  toggleHeatmap,
  toggleSatellite,
  handleNearMe,
  clearNearMe,
  getMapBounds,
  invalidateSize,
};