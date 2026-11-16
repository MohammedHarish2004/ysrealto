import express from 'express';
import {
  getOwners,
  getOwnerById,
  createOwner,
  updateOwner,
  toggleOwnerStatus,
  deleteOwner,
} from '../controllers/ownerController.js';

const router = express.Router();

router.get('/', getOwners);
router.get('/:id', getOwnerById);
router.post('/', createOwner);
router.put('/:id', updateOwner);
router.patch('/:id/status', toggleOwnerStatus);
router.delete('/:id', deleteOwner);

export default router;
