import express from 'express';
import {
  getAll,
  updateCertificate,
  updateStatus,
} from '../controllers/tdsController.js';

const router = express.Router();

router.get('/', getAll);
router.put('/:id/status', updateStatus);
router.put('/:id/certificate', updateCertificate);

export default router;
