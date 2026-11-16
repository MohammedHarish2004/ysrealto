import express from 'express';
import {
  getLineItems,
  getLineItemById,
  createLineItem,
  updateLineItem,
  deleteLineItem,
} from '../controllers/lineItemController.js';

const router = express.Router();

router.get('/', getLineItems);
router.get('/:id', getLineItemById);
router.post('/', createLineItem);
router.put('/:id', updateLineItem);
router.delete('/:id', deleteLineItem);

export default router;
