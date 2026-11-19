import express from 'express';
import { getFinancialReport } from '../controllers/reportController.js';

const router = express.Router();

router.get('/financial', getFinancialReport);

export default router;
