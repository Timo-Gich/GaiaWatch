/**
 * Main application entry point.
 * Orchestrates view switching, initializes modules, loads data,
 * handles filter subscriptions, and sets up periodic refresh.
 */

import { CONFIG } from './config.js';
import { formatDate, debounce, $el } from './utils.js';
import { fetchEvents, fetchStats, fetchCategories } from './api.js';
import filters from './filters.js';
import { initMap, updateMarkers, toggleHeatmap, toggleSatellite, handleNearMe, clearNearMe, invalidateSize } from './map.js';
import { initDashboard, updateDashboard } from './dashboard.js';

// --------------- State ---------------

let allEvents = [];        // Full event list from backend (client-side cache)
let allStats = null;        // Stats from backend
let isDataLoading = false;
let refreshInterval = null;
let currentView = CONFIG.VIEWS.MAP;

// Category ID → name mapping
let categoryMap = {};

// --------------- DOM References ---------------

const $mapContainer = () => $el('#map-container');
const $dashboardContainer = () => $el('#dashboard-container');
const $sidebar = () => $el('#sidebar');
const $loadingSpinner = () => $el('#loading-spinner');
const $errorToast = () => $el('#error-toast');
const $lastUpdated = () => $el('#last-updated');

// --------------- Initialization ---------------

document.addEventListener('DOMContentLoaded', () => {
  init();
});

async function init() {
  try {
    // 1. Initialize filter UI elements
    initFilterUI();

    // 2. Subscribe to filter changes
    filters.subscribe(handleFilterChange);

    // 3. Initialize map (always)
    const initialView = filters.getInitialMapView();
    initMap(
      'leaflet-map',
      initialView,
      // Callback to sync map position to URL
      (view) => filters.syncMapView(view)
    );

    // 4. Initialize dashboard
    initDashboard();

    // 5. Set up view toggle buttons
    initViewToggles();

    // 6. Load initial data
    showLoading(true);
    await loadData();
    showLoading(false);

    // 7. Set up periodic refresh
    refreshInterval = setInterval(refreshData, CONFIG.REFRESH_INTERVAL);

    // 8. Set up sidebar toggle
    initSidebarToggle();

    // 9. Set up geolocation
    initGeolocation();

    // 10. Update last-updated timestamp
    updateLastUpdated();

  } catch (err) {
    showLoading(false);
    showError('Failed to initialize application: ' + err.message);
    console.error('Initialization error:', err);
  }
}

// --------------- Data Loading ---------------

/**
 * Load events and stats from the backend based on current filter state.
 */
async function loadData() {
  const state = filters.getState();

  try {
    const [eventsData, statsData, categoriesData] = await Promise.all([
      fetchEvents({
        status: state.status,
        days: state.days,
        category: state.category,
        limit: state.limit,
      }),
      fetchStats({
        status: state.status,
        days: state.days,
        category: state.category,
        limit: state.limit,
      }),
      fetchCategories(),
    ]);

    allEvents = eventsData.events || [];
    allStats = statsData;

    // Build category map from categories endpoint
    if (categoriesData && categoriesData.categories) {
      categoryMap = {};
      for (const cat of categoriesData.categories) {
        categoryMap[cat.id] = cat.title;
      }
    }

    // Update category checkboxes if not yet initialized
    populateCategoryCheckboxes(categoriesData.categories);

    updateLastUpdated();
    return { events: allEvents, stats: allStats };
  } catch (err) {
    if (err.name === 'AbortError') {
      // Request was cancelled by a newer filter change — ignore
      return { events: allEvents, stats: allStats };
    }
    showError('Failed to fetch data: ' + err.message);
    throw err;
  }
}

/**
 * Refresh data in the background (without showing loading spinner).
 */
async function refreshData() {
  try {
    await loadData();
    applyFiltersAndUpdate();
  } catch (err) {
    // Silently fail on refresh — errors already shown by loadData
    console.warn('Refresh failed:', err.message);
  }
}

// --------------- Filter Handling ---------------

/**
 * Handle a filter change from the FilterState.
 * Different filter types trigger different levels of data refresh.
 * @param {string} filterName - Name of the changed filter
 * @param {object} state - Current filter state
 */
async function handleFilterChange(filterName, state) {
  try {
    // If search changed, do client-side filtering only
    if (filterName === 'search') {
      applyFiltersAndUpdate();
      return;
    }

    // If location changed, re-filter existing events & update
    if (filterName === 'location') {
      applyFiltersAndUpdate();
      return;
    }

    // For days, category, status — refetch from backend
    showLoading(true);
    await loadData();
    showLoading(false);
    applyFiltersAndUpdate();
  } catch (err) {
    showLoading(false);
    // Error already shown by loadData
  }
}

/**
 * Apply client-side filters (search, user location) to the current
 * event list and update both map and dashboard.
 */
function applyFiltersAndUpdate() {
  const state = filters.getState();
  let filteredEvents = [...allEvents];

  // Apply client-side search filter
  if (state.search) {
    const searchLower = state.search.toLowerCase();
    filteredEvents = filteredEvents.filter(
      (e) =>
        (e.title && e.title.toLowerCase().includes(searchLower)) ||
        (e.category && e.category.toLowerCase().includes(searchLower)) ||
        (e.id && e.id.toLowerCase().includes(searchLower))
    );
  }

  // Apply user location filter (if active)
  if (state.userLocation) {
    const { lat, lng, radiusKm } = state.userLocation;
    filteredEvents = filteredEvents.filter((e) => {
      if (!e.coordinates) return false;
      const dist = haversineDistance(lat, lng, e.coordinates[0], e.coordinates[1]);
      return dist <= (radiusKm || CONFIG.FILTERS.NEAR_ME_RADIUS_KM);
    });
  }

  // Update map
  updateMarkers(filteredEvents);

  // Update dashboard
  if (allStats) {
    updateDashboard(allStats, filteredEvents);
  }
}

// --------------- View Toggles ---------------

function initViewToggles() {
  const mapBtn = $el('#view-map-btn');
  const dashboardBtn = $el('#view-dashboard-btn');
  const splitBtn = $el('#view-split-btn');

  if (mapBtn) mapBtn.addEventListener('click', () => setView(CONFIG.VIEWS.MAP));
  if (dashboardBtn) dashboardBtn.addEventListener('click', () => setView(CONFIG.VIEWS.DASHBOARD));
  if (splitBtn) splitBtn.addEventListener('click', () => setView(CONFIG.VIEWS.SPLIT));

  // Set initial view
  setView(currentView);
}

function setView(view) {
  currentView = view;
  const app = $el('#app');
  const mapBtn = $el('#view-map-btn');
  const dashboardBtn = $el('#view-dashboard-btn');
  const splitBtn = $el('#view-split-btn');
  const sidebar = $el('#sidebar');

  // Remove all view classes
  app.classList.remove('view-map', 'view-dashboard', 'view-split');
  // Remove active states
  [mapBtn, dashboardBtn, splitBtn].forEach((btn) => btn?.classList.remove('active'));

  switch (view) {
    case CONFIG.VIEWS.MAP:
      app.classList.add('view-map');
      $mapContainer()?.classList.remove('hidden');
      $dashboardContainer()?.classList.add('hidden');
      sidebar?.classList.remove('hidden');
      mapBtn?.classList.add('active');
      break;
    case CONFIG.VIEWS.DASHBOARD:
      app.classList.add('view-dashboard');
      $mapContainer()?.classList.add('hidden');
      $dashboardContainer()?.classList.remove('hidden');
      sidebar?.classList.add('hidden');
      dashboardBtn?.classList.add('active');
      break;
    case CONFIG.VIEWS.SPLIT:
      app.classList.add('view-split');
      $mapContainer()?.classList.remove('hidden');
      $dashboardContainer()?.classList.remove('hidden');
      sidebar?.classList.remove('hidden');
      splitBtn?.classList.add('active');
      break;
  }

  // Fix Leaflet rendering when container becomes visible
  invalidateSize();
}

// --------------- Filter UI ---------------

function initFilterUI() {
  // Days slider
  const daysSlider = $el('#days-slider');
  const daysLabel = $el('#days-label');
  if (daysSlider && daysLabel) {
    daysSlider.value = CONFIG.FILTERS.DEFAULT_DAYS;
    daysLabel.textContent = `Last ${CONFIG.FILTERS.DEFAULT_DAYS} days`;
    daysSlider.addEventListener('input', () => {
      const val = parseInt(daysSlider.value, 10);
      daysLabel.textContent = `Last ${val} days`;
      filters.setDays(val);
    });
  }

  // Search input
  const searchInput = $el('#search-input');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      filters.setSearch(e.target.value);
    });
  }

  // Status toggle
  const statusToggle = $el('#status-toggle');
  if (statusToggle) {
    statusToggle.addEventListener('change', (e) => {
      filters.setStatus(e.target.checked ? 'closed' : 'open');
    });
  }

  // Heatmap toggle
  const heatmapToggle = $el('#heatmap-toggle');
  if (heatmapToggle) {
    heatmapToggle.addEventListener('change', (e) => {
      toggleHeatmap(e.target.checked);
    });
  }

  // Satellite toggle
  const satelliteToggle = $el('#satellite-toggle');
  if (satelliteToggle) {
    satelliteToggle.addEventListener('change', (e) => {
      toggleSatellite(e.target.checked);
    });
  }

  // "Near Me" button
  const nearMeBtn = $el('#nearme-btn');
  if (nearMeBtn) {
    nearMeBtn.addEventListener('click', () => {
      if (!navigator.geolocation) {
        showError('Geolocation is not supported by your browser.');
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const loc = handleNearMe(position, CONFIG.FILTERS.NEAR_ME_RADIUS_KM);
          filters.setUserLocation({
            ...loc,
            radiusKm: CONFIG.FILTERS.NEAR_ME_RADIUS_KM,
          });
          nearMeBtn.textContent = '📍 Clear Near Me';
          nearMeBtn.classList.add('active');
        },
        (err) => {
          showError('Geolocation error: ' + err.message);
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });

    // Reset Near Me on second click
    nearMeBtn.addEventListener('dblclick', () => {
      clearNearMe();
      filters.clearUserLocation();
      nearMeBtn.textContent = '📍 Near Me';
      nearMeBtn.classList.remove('active');
    });
  }
}

/**
 * Populate the category checkboxes in the sidebar.
 * @param {Array} categories - Array of { id, title } from backend
 */
function populateCategoryCheckboxes(categories) {
  const container = $el('#category-filters');
  if (!container || !categories || categories.length === 0) return;

  // Check if already populated
  if (container.children.length > 0) return;

  for (const cat of categories) {
    const label = document.createElement('label');
    label.className = 'category-checkbox';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = cat.id;
    checkbox.checked = true; // All checked by default
    checkbox.addEventListener('change', (e) => {
      filters.setCategory(cat.id, e.target.checked);
    });

    const color = CONFIG.CATEGORY_COLORS[cat.title] || CONFIG.DEFAULT_CATEGORY_COLOR;
    const dot = document.createElement('span');
    dot.className = 'color-dot';
    dot.style.backgroundColor = color;

    label.appendChild(checkbox);
    label.appendChild(dot);
    label.appendChild(document.createTextNode(cat.title));
    container.appendChild(label);
  }
}

// --------------- Sidebar Toggle ---------------

function initSidebarToggle() {
  const toggle = $el('#sidebar-toggle');
  const sidebar = $el('#sidebar');
  if (toggle && sidebar) {
    toggle.addEventListener('click', () => {
      sidebar.classList.toggle('collapsed');
      toggle.textContent = sidebar.classList.contains('collapsed') ? '☰' : '✕';
      invalidateSize();
    });
  }
}

// --------------- Geolocation ---------------

function initGeolocation() {
  // Geolocation handler already wired in initFilterUI
}

// --------------- UI Helpers ---------------

function showLoading(show) {
  isDataLoading = show;
  const spinner = $loadingSpinner();
  if (spinner) {
    spinner.classList.toggle('hidden', !show);
  }
}

function showError(message) {
  const toast = $errorToast();
  if (!toast) return;
  const msgEl = toast.querySelector('.error-message');
  if (msgEl) msgEl.textContent = message;
  toast.classList.remove('hidden');

  // Auto-hide after 8 seconds
  setTimeout(() => {
    toast.classList.add('hidden');
  }, 8000);

  // Retry button
  const retryBtn = toast.querySelector('.retry-btn');
  if (retryBtn) {
    retryBtn.onclick = async () => {
      toast.classList.add('hidden');
      showLoading(true);
      try {
        await loadData();
        applyFiltersAndUpdate();
      } catch (err) {
        showError('Retry failed: ' + err.message);
      }
      showLoading(false);
    };
  }
}

function updateLastUpdated() {
  const el = $lastUpdated();
  if (el) {
    el.textContent = `Last updated: ${new Date().toLocaleTimeString()}`;
  }
}

// Simple haversine for client-side distance filtering
function haversineDistance(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}