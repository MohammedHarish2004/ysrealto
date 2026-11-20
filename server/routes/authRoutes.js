import express from 'express';
import { login, getMe, changePassword } from '../controllers/authController.js';
import { authMiddleware } from '../middlewares/authMiddleware.js';

const router = express.Router();

// Public route: Login
router.post('/login', login);

// Protected routes: Me and Change Password
router.get('/me', authMiddleware, getMe);
router.post('/change-password', authMiddleware, changePassword);

export default router;
