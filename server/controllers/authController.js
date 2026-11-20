import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { get, run } from '../database/db.js';
import { config } from '../config/index.js';
import { logActivity } from '../utils/logger.js';

// POST /api/auth/login
export const login = async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Username and password are required',
      });
    }

    const trimmedUsername = String(username).trim();
    const user = await get(
      'SELECT id, username, password_hash FROM admin_users WHERE LOWER(username) = LOWER(?)',
      [trimmedUsername]
    );

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid username or password',
      });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid username or password',
      });
    }

    // Generate JWT with 30-day (1 month) expiry
    const token = jwt.sign(
      { id: user.id, username: user.username },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn }
    );

    await logActivity({
      action: 'ADMIN_LOGIN',
      entity_type: 'admin_user',
      entity_id: user.id,
      description: `Admin "${user.username}" logged in successfully`,
    });

    res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        username: user.username,
      },
    });
  } catch (err) {
    console.error('Error during login:', err);
    res.status(500).json({
      success: false,
      message: 'An internal error occurred during login',
      error: err.message,
    });
  }
};

// GET /api/auth/me
export const getMe = async (req, res) => {
  try {
    const user = await get(
      'SELECT id, username, created_at, updated_at FROM admin_users WHERE id = ?',
      [req.user.id]
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User account not found',
      });
    }

    res.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        created_at: user.created_at,
        updated_at: user.updated_at,
      },
    });
  } catch (err) {
    console.error('Error fetching current user:', err);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve profile',
      error: err.message,
    });
  }
};

// POST /api/auth/change-password
export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Current password and new password are required',
      });
    }

    if (String(newPassword).length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters long',
      });
    }

    const user = await get(
      'SELECT id, username, password_hash FROM admin_users WHERE id = ?',
      [req.user.id]
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Admin account not found',
      });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: 'Current password does not match',
      });
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await run(
      'UPDATE admin_users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [newHash, user.id]
    );

    await logActivity({
      action: 'ADMIN_PASSWORD_CHANGE',
      entity_type: 'admin_user',
      entity_id: user.id,
      description: `Admin "${user.username}" changed account password`,
    });

    res.json({
      success: true,
      message: 'Password changed successfully! You can now use your new password.',
    });
  } catch (err) {
    console.error('Error changing password:', err);
    res.status(500).json({
      success: false,
      message: 'Failed to change password',
      error: err.message,
    });
  }
};
