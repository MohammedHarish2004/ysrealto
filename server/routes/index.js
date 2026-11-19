import express from 'express';
import dashboardRoutes from './dashboardRoutes.js';
import ownerRoutes from './ownerRoutes.js';
import lineItemRoutes from './lineItemRoutes.js';
import customerRoutes from './customerRoutes.js';
import logsRoutes from './logsRoutes.js';
import invoiceRoutes from './invoiceRoutes.js';
import settingsRoutes from './settingsRoutes.js';
import receiptRoutes from './receiptRoutes.js';
import tdsRoutes from './tdsRoutes.js';
import reportRoutes from './reportRoutes.js';
import { get } from '../database/db.js';

const router = express.Router();

// Health check endpoint
router.get('/health', async (req, res) => {
  try {
    const dbCheck = await get('SELECT 1 as is_alive');
    res.json({
      status: 'ok',
      application: "Y's rialto Managing System",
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

// Mounted routes
router.use('/dashboard', dashboardRoutes);
router.use('/owners', ownerRoutes);
router.use('/line-items', lineItemRoutes);
router.use('/customers', customerRoutes);
router.use('/logs', logsRoutes);
router.use('/invoices', invoiceRoutes);
router.use('/settings', settingsRoutes);
router.use('/receipts', receiptRoutes);
router.use('/tds', tdsRoutes);
router.use('/reports', reportRoutes);

export default router;
