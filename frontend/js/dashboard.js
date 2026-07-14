/**
 * Dashboard module — metrics cards, Chart.js charts, sortable data table,
 * export to CSV/GeoJSON, and alerts display.
 */

import { CONFIG, getCategoryColor } from './config.js';
import { formatDate, escapeHtml, downloadBlob, $el } from './utils.js';

// Chart instances
let barChart = null;
let lineChart = null;

// Current data reference for exports
let currentEvents = [];
let currentStats = null;

// Table sort state
let sortColumn = null;
let sortDirection = 'asc';

/**
 * Initialize the dashboard: create metric cards, charts, and table structure.
 */
function initDashboard() {
  createMetricCards();
  createCharts();
  createTable();
  buildAlertsSection();
}

/**
 * Create the 4 metric cards in the top row.
 */
function createMetricCards() {
  const container = $el('#metric-cards');
  if (!container) return;

  container.innerHTML = `
    <div class="metric-card" id="metric-total">
      <div class="metric-icon">📊</div>
      <div class="metric-info">
        <div class="metric-value" id="metric-total-value">—</div>
        <div class="metric-label">Total Events</div>
      </div>
    </div>
    <div class="metric-card" id="metric-wildfires">
      <div class="metric-icon">🔥</div>
      <div class="metric-info">
        <div class="metric-value" id="metric-wildfires-value">—</div>
        <div class="metric-label">Wildfires</div>
      </div>
    </div>
    <div class="metric-card" id="metric-storms">
      <div class="metric-icon">⛈️</div>
      <div class="metric-info">
        <div class="metric-value" id="metric-storms-value">—</div>
        <div class="metric-label">Storms</div>
      </div>
    </div>
    <div class="metric-card" id="metric-recent">
      <div class="metric-icon">🕐</div>
      <div class="metric-info">
        <div class="metric-value" id="metric-recent-value">—</div>
        <div class="metric-label">Last 24h</div>
      </div>
    </div>
  `;
}

/**
 * Create the Chart.js bar and line charts.
 */
function createCharts() {
  const barCtx = $el('#chart-bar');
  const lineCtx = $el('#chart-line');

  if (barCtx) {
    barChart = new Chart(barCtx, {
      type: 'bar',
      data: {
        labels: [],
        datasets: [{
          label: 'Events by Category',
          data: [],
          backgroundColor: [],
          borderColor: [],
          borderWidth: 1,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.parsed.y} events`,
            },
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: { precision: 0 },
          },
          x: {
            ticks: { maxRotation: 45 },
          },
        },
      },
    });
  }

  if (lineCtx) {
    lineChart = new Chart(lineCtx, {
      type: 'line',
      data: {
        labels: [],
        datasets: [{
          label: 'Events per Day',
          data: [],
          borderColor: '#3B82F6',
          backgroundColor: 'rgba(59, 130, 246, 0.1)',
          fill: true,
          tension: 0.3,
          pointRadius: 4,
          pointBackgroundColor: '#3B82F6',
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.parsed.y} events`,
            },
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: { precision: 0 },
          },
        },
      },
    });
  }
}

/**
 * Create the sortable data table structure.
 */
function createTable() {
  const container = $el('#data-table');
  if (!container) return;

  container.innerHTML = `
    <div class="table-header">
      <input type="text" id="table-search" class="table-search" placeholder="Search table..." />
      <span class="table-count" id="table-count">0 events</span>
    </div>
    <div class="table-wrapper">
      <table>
        <thead>
          <tr>
            <th data-sort="title" class="sortable">Title <span class="sort-icon"></span></th>
            <th data-sort="category" class="sortable">Category <span class="sort-icon"></span></th>
            <th data-sort="date" class="sortable">Date <span class="sort-icon"></span></th>
            <th>Sources</th>
            <th>Alert</th>
          </tr>
        </thead>
        <tbody id="table-body"></tbody>
      </table>
    </div>
    <div class="table-footer">
      <button id="export-csv" class="btn btn-sm">Export CSV</button>
      <button id="export-geojson" class="btn btn-sm">Export GeoJSON</button>
    </div>
  `;

  // Sort on header click
  container.querySelectorAll('th[data-sort]').forEach((th) => {
    th.addEventListener('click', () => {
      const col = th.dataset.sort;
      if (sortColumn === col) {
        sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
      } else {
        sortColumn = col;
        sortDirection = 'asc';
      }
      renderTable(currentEvents);
    });
  });

  // Table search
  const searchInput = $el('#table-search');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      renderTable(currentEvents);
    });
  }

  // Export buttons
  $el('#export-csv')?.addEventListener('click', exportCSV);
  $el('#export-geojson')?.addEventListener('click', exportGeoJSON);
}

/**
 * Build the alerts section.
 */
function buildAlertsSection() {
  const container = $el('#alerts-section');
  if (!container) return;
  container.innerHTML = '<h3 class="section-title">⚠️ Alerts & High-Impact Events</h3><div id="alerts-list"></div>';
}

/**
 * Update all dashboard components with new data.
 * @param {object} stats - Stats from backend
 * @param {Array} events - Filtered events array
 */
function updateDashboard(stats, events) {
  currentStats = stats;
  currentEvents = events;

  updateMetricCards(stats);
  updateCharts(stats);
  renderTable(events);
  renderAlerts(events);
}

/**
 * Update the 4 metric cards with animation.
 * @param {object} stats
 */
function updateMetricCards(stats) {
  const animateValue = (el, value) => {
    if (!el) return;
    const current = parseInt(el.textContent, 10) || 0;
    const target = value;
    if (current === target) {
      el.textContent = target;
      return;
    }
    // Simple animation
    const step = Math.ceil(Math.abs(target - current) / 20);
    let temp = current;
    const interval = setInterval(() => {
      if (temp < target) {
        temp = Math.min(temp + step, target);
      } else {
        temp = Math.max(temp - step, target);
      }
      el.textContent = temp;
      if (temp === target) clearInterval(interval);
    }, 30);
  };

  animateValue($el('#metric-total-value'), stats.total || 0);
  animateValue($el('#metric-wildfires-value'), stats.perCategory?.Wildfires || stats.perCategory?.wildfires || 0);
  animateValue($el('#metric-storms-value'), stats.perCategory?.Storms || stats.perCategory?.storms || 0);
  animateValue($el('#metric-recent-value'), stats.recent24h || 0);
}

/**
 * Update the bar and line charts with current stats.
 * @param {object} stats
 */
function updateCharts(stats) {
  // Bar chart: events by category
  if (barChart && stats.perCategory) {
    const entries = Object.entries(stats.perCategory).sort((a, b) => b[1] - a[1]);
    barChart.data.labels = entries.map(([name]) => name);
    barChart.data.datasets[0].data = entries.map(([, count]) => count);
    barChart.data.datasets[0].backgroundColor = entries.map(([name]) => {
      const color = getCategoryColor(name);
      return color + '80'; // 50% opacity
    });
    barChart.data.datasets[0].borderColor = entries.map(([name]) => getCategoryColor(name));
    barChart.update();
  }

  // Line chart: timeline
  if (lineChart && stats.timeline) {
    const timeline = stats.timeline;
    lineChart.data.labels = timeline.map((t) => {
      const d = new Date(t.date);
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    });
    lineChart.data.datasets[0].data = timeline.map((t) => t.count);
    lineChart.update();
  }
}

/**
 * Render the sortable, filterable data table.
 * @param {Array} events
 */
function renderTable(events) {
  const tbody = $el('#table-body');
  const countEl = $el('#table-count');
  const searchInput = $el('#table-search');
  if (!tbody) return;

  const searchTerm = searchInput ? searchInput.value.toLowerCase() : '';

  // Filter by search
  let filtered = events;
  if (searchTerm) {
    filtered = events.filter(
      (e) =>
        e.title.toLowerCase().includes(searchTerm) ||
        e.category.toLowerCase().includes(searchTerm) ||
        e.id.toLowerCase().includes(searchTerm)
    );
  }

  // Sort
  if (sortColumn) {
    filtered = [...filtered].sort((a, b) => {
      let aVal, bVal;
      if (sortColumn === 'title') {
        aVal = (a.title || '').toLowerCase();
        bVal = (b.title || '').toLowerCase();
      } else if (sortColumn === 'category') {
        aVal = (a.category || '').toLowerCase();
        bVal = (b.category || '').toLowerCase();
      } else if (sortColumn === 'date') {
        aVal = a.date || '';
        bVal = b.date || '';
      }
      if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  }

  if (countEl) {
    countEl.textContent = `${filtered.length} of ${events.length} events`;
  }

  // Update sort icons
  document.querySelectorAll('th[data-sort]').forEach((th) => {
    const icon = th.querySelector('.sort-icon');
    if (icon) {
      icon.textContent = th.dataset.sort === sortColumn
        ? (sortDirection === 'asc' ? ' ▲' : ' ▼')
        : '';
    }
  });

  // Render rows
  tbody.innerHTML = filtered
    .map((event) => {
      const color = getCategoryColor(event.category);
      const sourcesHtml = (event.sources || [])
        .map((s) => `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener">${escapeHtml(s.id)}</a>`)
        .join(', ');

      const isAlert = (event.sources && event.sources.length > 1) || event.isRecent;

      return `
        <tr>
          <td title="${escapeHtml(event.title)}">${escapeHtml(event.title).substring(0, 60)}${event.title.length > 60 ? '…' : ''}</td>
          <td><span class="category-badge-sm" style="background:${color}20;color:${color}">${escapeHtml(event.category)}</span></td>
          <td>${formatDate(event.date)}</td>
          <td>${sourcesHtml || '—'}</td>
          <td>${isAlert ? '<span class="alert-badge">⚠️ High Impact</span>' : '—'}</td>
        </tr>
      `;
    })
    .join('');

  // Update sort icons in header
  updateSortIcons();
}

function updateSortIcons() {
  document.querySelectorAll('th[data-sort]').forEach((th) => {
    const icon = th.querySelector('.sort-icon');
    if (icon) {
      if (th.dataset.sort === sortColumn) {
        icon.textContent = sortDirection === 'asc' ? ' ▲' : ' ▼';
      } else {
        icon.textContent = '';
      }
    }
  });
}

/**
 * Render alerts for high-impact events.
 * @param {Array} events
 */
function renderAlerts(events) {
  const list = $el('#alerts-list');
  if (!list) return;

  const alerts = events.filter(
    (e) => (e.sources && e.sources.length > 1) || e.isRecent
  ).slice(0, 10); // Show top 10

  if (alerts.length === 0) {
    list.innerHTML = '<p class="no-alerts">No high-impact events to report.</p>';
    return;
  }

  list.innerHTML = alerts
    .map((event) => {
      const reasons = [];
      if (event.sources && event.sources.length > 1) reasons.push(`${event.sources.length} sources`);
      if (event.isRecent) reasons.push('Recently updated');

      return `
        <div class="alert-item">
          <span class="alert-icon">⚠️</span>
          <div class="alert-info">
            <strong>${escapeHtml(event.title)}</strong>
            <span class="alert-meta">${escapeHtml(event.category)} · ${formatDate(event.date)}</span>
            <span class="alert-reason">${reasons.join(', ')}</span>
          </div>
        </div>
      `;
    })
    .join('');
}

/**
 * Export current filtered events as CSV.
 */
function exportCSV() {
  if (currentEvents.length === 0) {
    alert('No events to export.');
    return;
  }

  const headers = ['ID', 'Title', 'Category', 'Date', 'Latitude', 'Longitude', 'Sources', 'Link'];
  const rows = currentEvents.map((e) => [
    e.id,
    `"${(e.title || '').replace(/"/g, '""')}"`,
    `"${e.category}"`,
    e.date || '',
    e.coordinates ? e.coordinates[0] : '',
    e.coordinates ? e.coordinates[1] : '',
    `"${(e.sources || []).map((s) => s.url).join('; ')}"`,
    e.link || '',
  ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, `eonet-events-${new Date().toISOString().split('T')[0]}.csv`);
}

/**
 * Export current filtered events as GeoJSON.
 */
function exportGeoJSON() {
  if (currentEvents.length === 0) {
    alert('No events to export.');
    return;
  }

  const features = currentEvents
    .filter((e) => e.coordinates)
    .map((e) => ({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [e.coordinates[1], e.coordinates[0]], // GeoJSON is [lng, lat]
      },
      properties: {
        id: e.id,
        title: e.title,
        category: e.category,
        date: e.date,
        link: e.link,
        sources: (e.sources || []).map((s) => s.url),
      },
    }));

  const geojson = {
    type: 'FeatureCollection',
    features,
  };

  const blob = new Blob([JSON.stringify(geojson, null, 2)], {
    type: 'application/geo+json;charset=utf-8;',
  });
  downloadBlob(blob, `eonet-events-${new Date().toISOString().split('T')[0]}.geojson`);
}

export { initDashboard, updateDashboard };