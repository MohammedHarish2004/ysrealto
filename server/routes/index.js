import express from 'express';
import dashboardRoutes from './dashboardRoutes.js';
import { get } from '../database/db.js';

const router = express.Router();

// Health check endpoint
router.get('/health', async (req, res) => {
  try {
    const dbCheck = await get('SELECT 1 as is_alive');
    res.json({
      status: 'ok',
      application: "Y's Realto Managing System",
      timestamp: new Date().toISOString(),
      database: dbCheck?.is_alive === 1 ? 'connected' : 'unreachable',
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      database: 'disconnected',
      error: error.message,
    });
  }
});

// Dashboard routes
router.use('/dashboard', dashboardRoutes);

export default router;
