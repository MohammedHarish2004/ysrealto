import express from 'express';
import {
  getInvoices,
  getInvoiceById,
  generateMonthlyInvoices,
  downloadInvoicePDF,
  regenerateInvoicePDF,
  deleteInvoice,
  bulkDeleteInvoices,
  batchSignInvoices,
  getTokenStatus,
  createManualInvoice,
  getEmailPreview,
  sendInvoiceEmail,
  getNextInvoiceNumberPreview,
  getMonthlyPreview,
  getBulkEmailPreview,
  bulkSendInvoiceEmail,
  updateInvoice,
} from '../controllers/invoiceController.js';

const router = express.Router();

router.get('/', getInvoices);
router.get('/token-status', getTokenStatus);
router.get('/next-number', getNextInvoiceNumberPreview);
router.get('/monthly-preview', getMonthlyPreview);
router.get('/bulk-email-preview', getBulkEmailPreview);
router.post('/bulk-send-email', bulkSendInvoiceEmail);
router.post('/generate-monthly', generateMonthlyInvoices);
router.post('/manual', createManualInvoice);
router.post('/batch-sign', batchSignInvoices);
router.post('/bulk-delete', bulkDeleteInvoices);
router.get('/:id', getInvoiceById);
router.put('/:id', updateInvoice);
router.get('/:id/pdf', downloadInvoicePDF);
router.get('/:id/email-preview', getEmailPreview);
router.post('/:id/send-email', sendInvoiceEmail);
router.post('/:id/regenerate-pdf', regenerateInvoicePDF);
router.delete('/:id', deleteInvoice);

export default router;
