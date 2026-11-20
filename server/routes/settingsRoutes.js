import express from 'express';
import { getSettings, updateSettings, testSmtpConnection, downloadBackup } from '../controllers/settingsController.js';

const router = express.Router();

router.get('/', getSettings);
router.put('/', updateSettings);
router.post('/test-smtp', testSmtpConnection);
router.get('/backup', downloadBackup);

export default router;
