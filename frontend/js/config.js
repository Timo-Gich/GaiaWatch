/**
 * Configuration constants for the EONET Event Monitor frontend.
 */

const CONFIG = {
  // Backend API base URL (relative for same-origin)
  API_BASE_URL: '/api',

  // Map defaults
  MAP: {
    DEFAULT_CENTER: [20, 0],
    DEFAULT_ZOOM: 2,
    MIN_ZOOM: 2,
    MAX_ZOOM: 18,
    TILE_URL: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    TILE_ATTRIBUTION:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    SATELLITE_WMS_URL: 'https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi',
    SATELLITE_LAYER: 'MODIS_Terra_CorrectedReflectance_TrueColor',
  },

  // Default filter values
  FILTERS: {
    DEFAULT_DAYS: 7,
    DEFAULT_STATUS: 'open',
    DEFAULT_LIMIT: 200,
    SEARCH_DEBOUNCE_MS: 300,
    NEAR_ME_RADIUS_KM: 500,
  },

  // Category colors for markers and badges
  CATEGORY_COLORS: {
    Wildfires: '#FF6B35',
    wildifires: '#FF6B35',
    Storms: '#004E98',
    storms: '#004E98',
    Volcanoes: '#D81159',
    volcanoes: '#D81159',
    'Sea and Lake Ice': '#73D2DE',
    seaLakeIce: '#73D2DE',
    Droughts: '#E6C229',
    droughts: '#E6C229',
    Earthquakes: '#7C3E8C',
    earthquakes: '#7C3E8C',
    Landslides: '#5C4B3D',
    landslides: '#5C4B3D',
    Floods: '#219EBC',
    floods: '#219EBC',
    'Severe Storms': '#1D3557',
    severeStorms: '#1D3557',
    'Snow': '#A8DADC',
    snow: '#A8DADC',
    'Temperature Extremes': '#E63946',
    temperatureExtremes: '#E63946',
    'Water Color': '#457B9D',
    waterColor: '#457B9D',
    'Manmade': '#6D6875',
    manmade: '#6D6875',
    Unknown: '#9CA3AF',
  },

  // Default category color fallback
  DEFAULT_CATEGORY_COLOR: '#9CA3AF',

  // View modes
  VIEWS: {
    MAP: 'map',
    DASHBOARD: 'dashboard',
    SPLIT: 'split',
  },

  // Refresh interval (ms) — 5 minutes
  REFRESH_INTERVAL: 5 * 60 * 1000,
};

/**
 * Get the color for a given category name.
 * @param {string} categoryName
 * @returns {string} Hex color code
 */
function getCategoryColor(categoryName) {
  return CONFIG.CATEGORY_COLORS[categoryName] || CONFIG.DEFAULT_CATEGORY_COLOR;
}

export { CONFIG, getCategoryColor };