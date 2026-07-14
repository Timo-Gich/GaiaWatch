/**
 * API client for communicating with the backend EONET proxy.
 */

import { CONFIG } from './config.js';

let abortController = null;

/**
 * Make a fetch request to the backend API with abort support.
 * @param {string} endpoint - API endpoint path (e.g., '/events')
 * @param {object} params - Query parameters
 * @returns {Promise<object>} Parsed JSON response
 */
async function apiFetch(endpoint, params = {}) {
  // Cancel any in-flight request
  if (abortController) {
    abortController.abort();
  }
  abortController = new AbortController();

  const url = new URL(`${CONFIG.API_BASE_URL}${endpoint}`, window.location.origin);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  });

  const response = await fetch(url.toString(), {
    signal: abortController.signal,
    headers: { 'Accept': 'application/json' },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `API error: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

/**
 * Fetch events from the backend.
 * @param {object} filters - Filter parameters
 * @param {string} [filters.status] - Event status
 * @param {number} [filters.days] - Number of days
 * @param {string} [filters.category] - Comma-separated category IDs
 * @param {number} [filters.limit] - Max events
 * @returns {Promise<{events: Array, total: number}>}
 */
async function fetchEvents(filters = {}) {
  const params = {
    status: filters.status || CONFIG.FILTERS.DEFAULT_STATUS,
    days: filters.days || CONFIG.FILTERS.DEFAULT_DAYS,
    category: filters.category || '',
    limit: filters.limit || CONFIG.FILTERS.DEFAULT_LIMIT,
  };
  return apiFetch('/events', params);
}

/**
 * Fetch aggregated statistics.
 * @param {object} filters - Filter parameters (same as fetchEvents)
 * @returns {Promise<{total: number, perCategory: object, recent24h: number, timeline: Array}>}
 */
async function fetchStats(filters = {}) {
  const params = {
    status: filters.status || CONFIG.FILTERS.DEFAULT_STATUS,
    days: filters.days || CONFIG.FILTERS.DEFAULT_DAYS,
    category: filters.category || '',
    limit: filters.limit || CONFIG.FILTERS.DEFAULT_LIMIT,
  };
  return apiFetch('/stats', params);
}

/**
 * Fetch available categories.
 * @returns {Promise<{categories: Array}>}
 */
async function fetchCategories() {
  return apiFetch('/categories');
}

/**
 * Fetch available WMS layers.
 * @returns {Promise<{layers: Array}>}
 */
async function fetchLayers() {
  return apiFetch('/layers');
}

export { fetchEvents, fetchStats, fetchCategories, fetchLayers };