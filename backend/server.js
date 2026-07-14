/**
 * EONET Global Event Monitor — Backend Server
 * Express server that serves the frontend static files and provides
 * a REST API proxying the NASA EONET API with caching.
 */

const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const apiRoutes = require('./routes/api');

const app = express();
const PORT = parseInt(process.env.PORT, 10) || 3001;
const NODE_ENV = process.env.NODE_ENV || 'development';

// --------------- Middleware ---------------

// CORS — allow frontend dev server or same-origin
app.use(cors({
  origin: NODE_ENV === 'development'
    ? ['http://localhost:3001', 'http://localhost:5173', 'http://127.0.0.1:3001']
    : true,
  methods: ['GET'],
  allowedHeaders: ['Content-Type'],
}));

// Parse JSON and URL-encoded bodies
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging in development
if (NODE_ENV === 'development') {
  app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
    next();
  });
}

// --------------- Static Files ---------------

// Serve frontend from the parent directory's frontend folder
const frontendPath = path.join(__dirname, '..', 'frontend');
app.use(express.static(frontendPath));

// --------------- API Routes ---------------

app.use('/api', apiRoutes);

// --------------- SPA Fallback ---------------

// All non-API, non-static routes serve index.html (for deep linking)
app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ error: 'API endpoint not found' });
  }
  res.sendFile(path.join(frontendPath, 'index.html'));
});

// --------------- Error Handler ---------------

app.use((err, req, res, _next) => {
  const statusCode = err.statusCode || 500;
  const message = NODE_ENV === 'production'
    ? 'An internal server error occurred'
    : err.message || 'Internal server error';

  console.error(`[ERROR] ${statusCode} - ${err.message}`);
  if (NODE_ENV === 'development' && err.stack) {
    console.error(err.stack);
  }

  res.status(statusCode).json({
    error: message,
    status: statusCode,
    ...(NODE_ENV === 'development' && { stack: err.stack }),
  });
});

// --------------- Start Server ---------------

app.listen(PORT, () => {
  console.log(`
  ╔═══════════════════════════════════════════╗
  ║   EONET Global Event Monitor              ║
  ║   Server running on http://localhost:${PORT}  ║
  ║   Environment: ${NODE_ENV.padEnd(20)}║
  ╚═══════════════════════════════════════════╝
  `);
});

module.exports = app; // For testing