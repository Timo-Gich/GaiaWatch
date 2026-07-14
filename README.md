# EONET Global Event Monitor

A production-ready single-page application that visualizes global natural events from the **NASA EONET API** on an interactive map and real-time monitoring dashboard.

## Features

### 🗺️ Interactive Map (Leaflet)
- **Color-coded markers** by event category (wildfires, storms, floods, volcanoes, etc.)
- **Marker clustering** for high-density areas
- **Rich popups** with event details, source links, and EONET links
- **Category checkboxes** to toggle event types on/off
- **Date range slider** (1–30 days) to adjust the time window
- **Search** by title/category (client-side, debounced)
- **Heatmap overlay** (Leaflet.heat) for density visualization
- **Satellite overlay** (NASA GIBS WMS) for imagery context
- **"Near Me" geolocation** to find events near your location
- **Shareable URLs** with map position and filter state in the URL

### 📊 Real-Time Dashboard (Chart.js)
- **4 metric cards** (Total Events, Wildfires, Storms, Last 24h) with animated counters
- **Bar chart** — Events by category
- **Line chart** — Events over time (timeline)
- **Sortable data table** with search, column sorting, and row alerts
- **CSV & GeoJSON export** of filtered event data
- **Alerts section** highlighting high-impact events (multi-source, recently updated)

### 🔄 Shared Filters
Filters (category, date range, search) are **shared** between map and dashboard. Change a filter in one view, and it updates in both. Different filter types trigger appropriate data refresh levels:
- **Search/location** → client-side filtering only (instant)
- **Category/days/status** → re-fetch from backend (5-min cached)

### 📱 Responsive Layout
- **Map view** — Full-screen map with sidebar
- **Dashboard view** — Full-screen dashboard with charts, table, export
- **Split view** — Map (55%) + Dashboard (45%) side-by-side on desktop, stacked on mobile
- Collapsible sidebar on mobile

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Node.js (v18+) + Express 4 |
| Backend Caching | node-cache (5-min TTL, configurable) |
| Frontend | Vanilla JS (ES Modules) — no frameworks |
| Map | Leaflet 1.9 + MarkerCluster + Leaflet.heat |
| Charts | Chart.js 4 |
| Styling | Tailwind CSS (CDN) + Custom CSS |
| CDN Libraries | Leaflet, Chart.js, Tailwind, Font Awesome |

## Project Structure

```
├── backend/
│   ├── package.json
│   ├── .env
│   ├── server.js              # Express server, static serving, error handling
│   ├── routes/
│   │   └── api.js             # API routes: /api/events, /api/stats, /api/categories, /api/layers
│   ├── services/
│   │   └── eonetService.js    # EONET fetch, caching, data processing
│   └── utils/
│       └── helpers.js         # Date formatting, Haversine distance, groupBy
├── frontend/
│   ├── index.html             # SPA entry point
│   ├── css/
│   │   └── style.css          # Custom styles (dark theme, responsive)
│   └── js/
│       ├── app.js             # Main orchestration, view switching, data loading
│       ├── api.js             # Backend API client with AbortController support
│       ├── config.js          # Constants, category colors, default settings
│       ├── dashboard.js       # Dashboard: metrics, charts, table, export, alerts
│       ├── filters.js         # Filter state (observer pattern), URL sync
│       ├── map.js             # Leaflet map, markers, clusters, popups, overlays
│       └── utils.js           # DOM helpers, debounce, Haversine, date formatting
├── .gitignore
└── README.md
```

## Quick Start

### Prerequisites
- Node.js v18+ (v24 recommended)
- npm

### 1. Clone and install

```bash
cd eonet-global-event-monitor
cd backend && npm install
```

### 2. Configure environment (optional)

Edit `backend/.env`:

```env
PORT=3001
NODE_ENV=development
CACHE_TTL_SECONDS=300
```

### 3. Run the server

```bash
cd backend
npm start
```

Or with auto-reload on file changes:

```bash
npm run dev
```

### 4. Open in browser

Navigate to [http://localhost:3001](http://localhost:3001)

The server serves both the backend API and the frontend static files, so everything runs from a single port.

## API Endpoints

| Endpoint | Parameters | Description |
|----------|-----------|-------------|
| `GET /api/events` | `status`, `days`, `category`, `limit` | Processed event list |
| `GET /api/stats` | `status`, `days`, `category`, `limit` | Aggregated statistics |
| `GET /api/categories` | — | All available categories |
| `GET /api/layers` | — | WMS overlay layers (with NASA GIBS fallback) |

All API responses are cached on the backend for 5 minutes (configurable via `CACHE_TTL_SECONDS`).

## Design Decisions

- **No build tool**: CDN scripts for all libraries, plain `<script type="module">` for ES modules.
- **Native fetch**: Node v24 has stable global `fetch` — no `node-fetch` dependency needed.
- **Observer pattern**: Filters decoupled from views via pub/sub. Adding new views is trivial.
- **Client-side caching**: Events stored in memory; search/location changes don't trigger backend calls.
- **AbortController**: In-flight requests are cancelled when filters change rapidly (race condition prevention).
- **Dark theme**: Modern glassmorphism aesthetic with dark backgrounds to reduce eye strain.

## Deployment

```bash
# Set production mode
NODE_ENV=production

# Specify port
PORT=8080

# Run
node backend/server.js
```

## License

MIT