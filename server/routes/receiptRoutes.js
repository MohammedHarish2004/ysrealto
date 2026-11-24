import express from 'express';
import {
  getAll,
  getById,
  create,
  updateReceipt,
  downloadPdf,
  sendReceiptEmail,
  sendBulkReceiptEmail,
  deleteReceipt,
  linkInvoice,
  getAllCredits,
  getCustomerCredits,
  getReceiptEmailPreview,
} from '../controllers/receiptController.js';

const router = express.Router();

router.get('/credits/all', getAllCredits);
router.get('/credits/customer/:customerId', getCustomerCredits);
router.get('/', getAll);
router.post('/', create);
router.get('/:id', getById);
router.get('/:id/email-preview', getReceiptEmailPreview);
router.put('/:id', updateReceipt);
router.get('/:id/pdf', downloadPdf);
router.put('/:id/link-invoice', linkInvoice);
router.post('/:id/send-email', sendReceiptEmail);
router.post('/bulk-email', sendBulkReceiptEmail);
router.delete('/:id', deleteReceipt);

export default router;
