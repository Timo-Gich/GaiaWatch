/**
 * Filters module — manages filter state, notifies subscribers on change,
 * and syncs with URL query parameters.
 */

import { CONFIG } from './config.js';
import { debounce } from './utils.js';

/**
 * FilterState class using observer pattern.
 * Maintains current filter values and notifies all subscribers when filters change.
 */
class FilterState {
  constructor() {
    this._listeners = [];
    this._filters = {
      status: CONFIG.FILTERS.DEFAULT_STATUS,
      days: CONFIG.FILTERS.DEFAULT_DAYS,
      category: '',    // comma-separated category IDs (for backend)
      categoryNames: [], // display names for checkbox state
      search: '',
      limit: CONFIG.FILTERS.DEFAULT_LIMIT,
      userLocation: null, // { lat, lng } or null
      nearMeRadius: CONFIG.FILTERS.NEAR_ME_RADIUS_KM,
    };

    // Parse initial URL params
    this._parseURLParams();

    // Debounced search update
    this._debouncedSearch = debounce((value) => {
      this._filters.search = value;
      this._notify('search');
    }, CONFIG.FILTERS.SEARCH_DEBOUNCE_MS);
  }

  /**
   * Subscribe to filter changes.
   * @param {Function} listener - Called with (filterName, newState) when filters change
   * @returns {Function} Unsubscribe function
   */
  subscribe(listener) {
    this._listeners.push(listener);
    return () => {
      this._listeners = this._listeners.filter((l) => l !== listener);
    };
  }

  /**
   * Notify all subscribers of a filter change.
   * @param {string} name - Name of the changed filter
   */
  _notify(name) {
    const state = this.getState();
    for (const listener of this._listeners) {
      try {
        listener(name, state);
      } catch (err) {
        console.error('Filter listener error:', err);
      }
    }
    this._syncURL();
  }

  /**
   * Get the current filter state (immutable copy).
   * @returns {object}
   */
  getState() {
    return { ...this._filters };
  }

  /**
   * Set the days filter (from timeline slider).
   * @param {number} days - 1 to 30
   */
  setDays(days) {
    const d = Math.max(1, Math.min(30, parseInt(days, 10) || CONFIG.FILTERS.DEFAULT_DAYS));
    if (d !== this._filters.days) {
      this._filters.days = d;
      this._notify('days');
    }
  }

  /**
   * Toggle a category filter.
   * @param {string} categoryId - Category ID (e.g., 'wildfires')
   * @param {boolean} enabled - Whether this category is enabled
   */
  setCategory(categoryId, enabled) {
    const cats = this._filters.category ? this._filters.category.split(',').filter(Boolean) : [];

    if (enabled) {
      // Add if not already present
      if (!cats.includes(categoryId)) {
        cats.push(categoryId);
      }
    } else {
      // Remove
      const idx = cats.indexOf(categoryId);
      if (idx !== -1) {
        cats.splice(idx, 1);
      }
    }

    this._filters.category = cats.join(',');
    this._notify('category');
  }

  /**
   * Set all categories at once (for initial load).
   * @param {Array<string>} categoryIds
   */
  setCategories(categoryIds) {
    this._filters.category = categoryIds.join(',');
  }

  /**
   * Set the search text (debounced).
   * @param {string} text
   */
  setSearch(text) {
    this._debouncedSearch(text);
  }

  /**
   * Immediately set search text (for URL restore).
   * @param {string} text
   */
  setSearchImmediate(text) {
    this._filters.search = text || '';
    this._notify('search');
  }

  /**
   * Set event status.
   * @param {string} status - 'open' or 'closed'
   */
  setStatus(status) {
    if (status !== 'open' && status !== 'closed') return;
    if (status !== this._filters.status) {
      this._filters.status = status;
      this._notify('status');
    }
  }

  /**
   * Set user location from Geolocation API.
   * @param {object} location - { lat, lng }
   */
  setUserLocation(location) {
    this._filters.userLocation = location;
    this._notify('location');
  }

  /**
   * Clear user location.
   */
  clearUserLocation() {
    this._filters.userLocation = null;
    this._notify('location');
  }

  /**
   * Parse URL search params and set initial filter state.
   */
  _parseURLParams() {
    const params = new URLSearchParams(window.location.search);
    const days = params.get('days');
    const category = params.get('category');
    const status = params.get('status');
    const search = params.get('search');
    const lat = params.get('lat');
    const lng = params.get('lng');

    if (days) this._filters.days = Math.max(1, Math.min(30, parseInt(days, 10)));
    if (category) this._filters.category = category;
    if (status) this._filters.status = status;
    if (search) this._filters.search = search;

    // Restore map position from URL hash
    const hash = window.location.hash.replace('#', '');
    if (hash) {
      try {
        const hashParams = new URLSearchParams(hash);
        const mapLat = parseFloat(hashParams.get('mapLat'));
        const mapLng = parseFloat(hashParams.get('mapLng'));
        const zoom = parseInt(hashParams.get('zoom'), 10);
        if (!isNaN(mapLat) && !isNaN(mapLng)) {
          this._initialMapView = { lat: mapLat, lng: mapLng, zoom: zoom || undefined };
        }
      } catch {
        // Ignore malformed hash
      }
    }
  }

  /**
   * Sync current filter state to URL search params (without reloading).
   */
  _syncURL() {
    const params = new URLSearchParams();

    if (this._filters.days !== CONFIG.FILTERS.DEFAULT_DAYS) {
      params.set('days', String(this._filters.days));
    }
    if (this._filters.category) {
      params.set('category', this._filters.category);
    }
    if (this._filters.status !== CONFIG.FILTERS.DEFAULT_STATUS) {
      params.set('status', this._filters.status);
    }
    if (this._filters.search) {
      params.set('search', this._filters.search);
    }

    const queryStr = params.toString();
    const newURL = queryStr
      ? `${window.location.pathname}?${queryStr}${window.location.hash}`
      : `${window.location.pathname}${window.location.hash}`;

    window.history.replaceState(null, '', newURL);
  }

  /**
   * Sync map view to URL hash (called by map.js).
   * @param {object} view - { lat, lng, zoom }
   */
  syncMapView(view) {
    const searchParams = window.location.search;
    const hash = `#mapLat=${view.lat.toFixed(4)}&mapLng=${view.lng.toFixed(4)}&zoom=${view.zoom}`;
    const newURL = `${window.location.pathname}${searchParams}${hash}`;
    window.history.replaceState(null, '', newURL);
  }

  /**
   * Get initial map view parsed from URL (if any).
   * @returns {object|null}
   */
  getInitialMapView() {
    return this._initialMapView || null;
  }
}

// Singleton instance
const filters = new FilterState();

export default filters;
export { FilterState };