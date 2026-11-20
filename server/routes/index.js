import express from 'express';
import authRoutes from './authRoutes.js';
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
import { authMiddleware } from '../middlewares/authMiddleware.js';
import { get } from '../database/db.js';

const router = express.Router();

// Health check endpoint (Public)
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

// Auth Routes (Login is public, Me & Change-password are protected)
router.use('/auth', authRoutes);

// Protected Operational Routes
router.use('/dashboard', authMiddleware, dashboardRoutes);
router.use('/owners', authMiddleware, ownerRoutes);
router.use('/line-items', authMiddleware, lineItemRoutes);
router.use('/customers', authMiddleware, customerRoutes);
router.use('/logs', authMiddleware, logsRoutes);
router.use('/invoices', authMiddleware, invoiceRoutes);
router.use('/settings', authMiddleware, settingsRoutes);
router.use('/receipts', authMiddleware, receiptRoutes);
router.use('/tds', authMiddleware, tdsRoutes);
router.use('/reports', authMiddleware, reportRoutes);

export default router;
