import express from 'express';
import {
  getActivityLogs,
  getCustomerLogs,
  deleteCustomerLog,
  clearCustomerLogs,
  deleteActivityLog,
  clearActivityLogs,
} from '../controllers/logsController.js';

const router = express.Router();

router.get('/activity', getActivityLogs);
router.delete('/activity/all', clearActivityLogs);
router.delete('/activity/:id', deleteActivityLog);
router.get('/customer/:id', getCustomerLogs);
router.delete('/customer-log/:logId', deleteCustomerLog);
router.delete('/customer/:customerId/all', clearCustomerLogs);

export default router;
