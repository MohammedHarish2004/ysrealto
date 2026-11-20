import express from 'express';
import {
  getAll,
  recordTds,
  getAllCredits,
  getCustomerCredits,
  updateCertificate,
  updateStatus,
  updateTds,
  deleteTds,
  deleteCredit,
  updateCredit,
} from '../controllers/tdsController.js';

const router = express.Router();

router.get('/', getAll);
router.post('/record', recordTds);
router.get('/credits', getAllCredits);
router.get('/credits/customer/:customerId', getCustomerCredits);
router.put('/credits/:id', updateCredit);
router.delete('/credits/:id', deleteCredit);
router.put('/:id/status', updateStatus);
router.put('/:id/certificate', updateCertificate);
router.put('/:id', updateTds);
router.delete('/:id', deleteTds);

export default router;
