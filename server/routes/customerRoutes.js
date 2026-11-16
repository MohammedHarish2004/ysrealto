import express from 'express';
import {
  getCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  toggleCustomerStatus,
  deleteCustomer,
  previewDistribution,
} from '../controllers/customerController.js';

const router = express.Router();

router.get('/', getCustomers);
router.post('/distribution-preview', previewDistribution);
router.get('/:id', getCustomerById);
router.post('/', createCustomer);
router.put('/:id', updateCustomer);
router.patch('/:id/status', toggleCustomerStatus);
router.delete('/:id', deleteCustomer);

export default router;
