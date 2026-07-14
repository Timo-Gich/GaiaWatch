/**
 * Utility helper functions for the EONET backend.
 */

/**
 * Format an ISO date string into a human-readable format.
 * @param {string} isoString - ISO 8601 date string
 * @returns {string} Formatted date string (e.g., "Jan 15, 2025")
 */
function formatDate(isoString) {
  if (!isoString) return 'N/A';
  try {
    return new Date(isoString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return 'Invalid date';
  }
}

/**
 * Calculate the Haversine distance between two geographic coordinates.
 * @param {number} lat1 - Latitude of point 1 in degrees
 * @param {number} lng1 - Longitude of point 1 in degrees
 * @param {number} lat2 - Latitude of point 2 in degrees
 * @param {number} lng2 - Longitude of point 2 in degrees
 * @returns {number} Distance in kilometers
 */
function haversineDistance(lat1, lng1, lat2, lng2) {
  const R = 6371; // Earth's radius in km
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Group an array of objects by a specified key.
 * @param {Array} arr - Array of objects
 * @param {string} key - Key to group by
 * @returns {Map} Map of grouped items
 */
function groupBy(arr, key) {
  const map = new Map();
  for (const item of arr) {
    const val = item[key];
    if (!map.has(val)) {
      map.set(val, []);
    }
    map.get(val).push(item);
  }
  return map;
}

/**
 * Utility sleep function (for retry logic).
 * @param {number} ms - Milliseconds to sleep
 * @returns {Promise<void>}
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Check if a date is within the last N hours from now.
 * @param {string|Date} date - Date to check
 * @param {number} hours - Number of hours (default 24)
 * @returns {boolean}
 */
function isWithinLastHours(date, hours = 24) {
  const then = new Date(date).getTime();
  const now = Date.now();
  return now - then <= hours * 60 * 60 * 1000;
}

module.exports = {
  formatDate,
  haversineDistance,
  groupBy,
  sleep,
  isWithinLastHours,
};