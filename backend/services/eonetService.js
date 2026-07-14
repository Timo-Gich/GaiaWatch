/**
 * EONET Service — handles fetching, processing, and caching of NASA EONET API data.
 * Uses native fetch (Node v18+) and node-cache for response caching.
 */

const NodeCache = require('node-cache');

// Cache with 5-minute default TTL (configurable via env)
const cache = new NodeCache({
  stdTTL: parseInt(process.env.CACHE_TTL_SECONDS, 10) || 300,
  checkperiod: 60,
});

const EONET_BASE_URL = 'https://eonet.gsfc.nasa.gov/api/v3';

/**
 * Fetch events from the EONET API, with caching.
 * @param {object} params - Query parameters
 * @param {string} [params.status='open'] - Event status: 'open' or 'closed'
 * @param {number} [params.days=7] - Number of days to look back
 * @param {string} [params.category=''] - Comma-separated category IDs
 * @param {number} [params.limit=200] - Maximum number of events
 * @returns {Promise<object>} Raw EONET API response
 */
async function fetchRawEvents({ status = 'open', days = 7, category = '', limit = 200 } = {}) {
  const cacheKey = `events_${status}_${days}_${category}_${limit}`;
  const cached = cache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const url = new URL(`${EONET_BASE_URL}/events`);
  url.searchParams.set('status', status);
  url.searchParams.set('days', String(days));
  url.searchParams.set('limit', String(limit));
  if (category) {
    url.searchParams.set('category', category);
  }

  const response = await fetch(url.toString(), {
    headers: { 'Accept': 'application/json' },
    signal: AbortSignal.timeout(10000), // 10s timeout
  });

  if (!response.ok) {
    throw new Error(`EONET API responded with status ${response.status}: ${response.statusText}`);
  }

  const data = await response.json();
  cache.set(cacheKey, data);
  return data;
}

/**
 * Process raw EONET events into a clean, normalized format.
 * @param {object} rawData - Raw response from EONET /events endpoint
 * @returns {Array} Array of processed event objects
 */
function processEvents(rawData) {
  if (!rawData || !rawData.events || !Array.isArray(rawData.events)) {
    return [];
  }

  return rawData.events.map((event) => {
    // Extract the first available geometry (coordinates)
    const geometry = event.geometry && event.geometry.length > 0 ? event.geometry[0] : null;
    const coordinates = geometry
      ? [geometry.coordinates[1], geometry.coordinates[0]] // [lat, lng]
      : null;

    // Extract category name and ID
    const categories = event.categories && event.categories.length > 0 ? event.categories[0] : null;
    const categoryName = categories ? categories.title : 'Unknown';
    const categoryId = categories ? categories.id : null;

    // Format sources as clickable links
    const sources = (event.sources || []).map((src) => ({
      id: src.id,
      url: src.url,
    }));

    // Date handling: use the geometry date if available, fallback to event date
    const date = geometry && geometry.date ? geometry.date : event.date || null;

    return {
      id: event.id,
      title: event.title,
      description: event.description || null,
      category: categoryName,
      categoryId,
      date,
      closed: event.closed || null,
      coordinates,
      sources,
      link: event.link || null,
      // Flag if recently updated (within last 24h)
      isRecent: date ? (Date.now() - new Date(date).getTime()) < 24 * 60 * 60 * 1000 : false,
    };
  });
}

/**
 * Get normalized events from EONET.
 * @param {object} params - Query parameters (same as fetchRawEvents)
 * @returns {Promise<{events: Array, total: number}>}
 */
async function getEvents(params) {
  const rawData = await fetchRawEvents(params);
  const events = processEvents(rawData);
  const total = rawData.total || events.length;
  return { events, total };
}

/**
 * Get aggregated statistics from events.
 * @param {object} params - Query parameters
 * @returns {Promise<object>} Stats object
 */
async function getStats(params) {
  const { events } = await getEvents(params);

  // Count per category
  const perCategory = {};
  for (const event of events) {
    const cat = event.category || 'Unknown';
    perCategory[cat] = (perCategory[cat] || 0) + 1;
  }

  // Count events in the last 24 hours
  const recent24h = events.filter((e) => e.isRecent).length;

  // Build timeline (events per day for the last N days)
  const days = parseInt(params.days, 10) || 7;
  const timeline = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    const dateStr = date.toISOString().split('T')[0];
    const count = events.filter((e) => {
      if (!e.date) return false;
      const eventDate = new Date(e.date).toISOString().split('T')[0];
      return eventDate === dateStr;
    }).length;
    timeline.push({ date: dateStr, count });
  }

  return {
    total: events.length,
    perCategory,
    recent24h,
    timeline,
  };
}

/**
 * Get all available event categories.
 * First tries to derive from current events, falls back to EONET categories endpoint.
 * @returns {Promise<Array>} Array of category objects { id, title }
 */
async function getCategories() {
  const cacheKey = 'categories';
  const cached = cache.get(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    const response = await fetch(`${EONET_BASE_URL}/categories`, {
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) {
      const data = await response.json();
      const categories = (data.categories || []).map((cat) => ({
        id: cat.id,
        title: cat.title,
        color: cat.color || null,
      }));
      cache.set(cacheKey, categories, 3600); // Cache categories for 1 hour
      return categories;
    }
  } catch (err) {
    console.warn('Failed to fetch categories from EONET, deriving from events:', err.message);
  }

  // Fallback: derive from a recent events query
  const rawData = await fetchRawEvents({ status: 'open', days: 30, limit: 500 });
  const events = processEvents(rawData);
  const catMap = new Map();
  for (const event of events) {
    if (event.categoryId && !catMap.has(event.categoryId)) {
      catMap.set(event.categoryId, { id: event.categoryId, title: event.category });
    }
  }
  const categories = Array.from(catMap.values());
  cache.set(cacheKey, categories, 600);
  return categories;
}

/**
 * Fetch available WMS layers from EONET (or return a curated set).
 * @returns {Promise<Array>} Array of layer objects
 */
async function getLayers() {
  const cacheKey = 'layers';
  const cached = cache.get(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    const response = await fetch(`${EONET_BASE_URL}/layers`, {
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) {
      const data = await response.json();
      const layers = (data.layers || []).map((layer) => ({
        id: layer.id,
        title: layer.title,
        wmsUrl: layer.wmsUrl || null,
        layers: layer.layers || null,
      }));
      cache.set(cacheKey, layers, 3600);
      return layers;
    }
  } catch (err) {
    console.warn('Failed to fetch layers from EONET:', err.message);
  }

  // Fallback with NASA GIBS layers that work well for natural event visualization
  const fallbackLayers = [
    {
      id: 'nasa-gibs-modis-thermal',
      title: 'MODIS Thermal Anomalies & Fire',
      wmsUrl: 'https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi',
      layers: 'MODIS_Terra_Thermal_Anomalies_Day',
    },
    {
      id: 'nasa-gibs-viirs-fire',
      title: 'VIIRS Fire Thermal Anomalies',
      wmsUrl: 'https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi',
      layers: 'VIIRS_SNPP_Thermal_Anomalies_375m_Day',
    },
    {
      id: 'nasa-gibs-modis-corrected',
      title: 'MODIS Corrected Reflectance',
      wmsUrl: 'https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi',
      layers: 'MODIS_Terra_CorrectedReflectance_TrueColor',
    },
  ];
  cache.set(cacheKey, fallbackLayers, 3600);
  return fallbackLayers;
}

module.exports = {
  getEvents,
  getStats,
  getCategories,
  getLayers,
  // Exported for testing / direct access
  fetchRawEvents,
  processEvents,
};