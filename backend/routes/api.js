/**
 * API Routes for the EONET Event Monitor.
 * Provides endpoints for events, stats, categories, and layers.
 */

const express = require('express');
const router = express.Router();
const eonetService = require('../services/eonetService');

/**
 * GET /api/events
 * Fetch and return processed EONET events.
 */
router.get('/events', async (req, res, next) => {
  try {
    const params = {
      status: req.query.status || 'open',
      days: parseInt(req.query.days, 10) || 7,
      category: req.query.category || '',
      limit: parseInt(req.query.limit, 10) || 200,
    };

    const result = await eonetService.getEvents(params);
    res.json({
      events: result.events,
      total: result.total,
      params,
    });
  } catch (err) {
    // Pass to error handler with context
    err.statusCode = err.statusCode || 502;
    err.message = `Failed to fetch events: ${err.message}`;
    next(err);
  }
});

/**
 * GET /api/stats
 * Return aggregated statistics from events.
 */
router.get('/stats', async (req, res, next) => {
  try {
    const params = {
      status: req.query.status || 'open',
      days: parseInt(req.query.days, 10) || 7,
      category: req.query.category || '',
      limit: parseInt(req.query.limit, 10) || 200,
    };

    const stats = await eonetService.getStats(params);
    res.json(stats);
  } catch (err) {
    err.statusCode = err.statusCode || 502;
    err.message = `Failed to fetch stats: ${err.message}`;
    next(err);
  }
});

/**
 * GET /api/categories
 * Return all available event categories.
 */
router.get('/categories', async (req, res, next) => {
  try {
    const categories = await eonetService.getCategories();
    res.json({ categories });
  } catch (err) {
    err.statusCode = err.statusCode || 502;
    err.message = `Failed to fetch categories: ${err.message}`;
    next(err);
  }
});

/**
 * GET /api/layers
 * Return available WMS overlay layers.
 */
router.get('/layers', async (req, res, next) => {
  try {
    const layers = await eonetService.getLayers();
    res.json({ layers });
  } catch (err) {
    err.statusCode = err.statusCode || 502;
    err.message = `Failed to fetch layers: ${err.message}`;
    next(err);
  }
});

module.exports = router;