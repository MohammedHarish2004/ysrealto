import express from 'express';
import { getSettings, updateSettings, testSmtpConnection } from '../controllers/settingsController.js';

const router = express.Router();

router.get('/', getSettings);
router.put('/', updateSettings);
router.post('/test-smtp', testSmtpConnection);

export default router;
