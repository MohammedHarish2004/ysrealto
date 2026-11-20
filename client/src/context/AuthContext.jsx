import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authService } from '../services/api';
import { useToast } from './ToastContext';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('auth_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('auth_token') || null);
  const [isLoading, setIsLoading] = useState(true);

  const toast = useToast();

  const logout = useCallback((reason) => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
    setToken(null);
    setUser(null);
    if (reason) {
      toast.error(reason);
    }
  }, [toast]);

  // Listen for session expiry from API interceptor
  useEffect(() => {
    const handleExpired = (e) => {
      const msg = e.detail?.message || 'Session expired. Please login again.';
      logout(msg);
    };

    window.addEventListener('auth:expired', handleExpired);
    return () => window.removeEventListener('auth:expired', handleExpired);
  }, [logout]);

  // Verify session on mount if token exists
  useEffect(() => {
    const verifyToken = async () => {
      const storedToken = localStorage.getItem('auth_token');
      if (!storedToken) {
        setIsLoading(false);
        return;
      }

      try {
        const res = await authService.getMe();
        if (res && res.success && res.user) {
          setUser(res.user);
          localStorage.setItem('auth_user', JSON.stringify(res.user));
        } else {
          logout('Session invalid. Please login again.');
        }
      } catch (err) {
        console.warn('Session verification failed:', err.message);
        logout('Session expired. Please login again.');
      } finally {
        setIsLoading(false);
      }
    };

    verifyToken();
  }, [logout]);

  const login = async (username, password) => {
    try {
      const res = await authService.login(username, password);
      if (res && res.success && res.token) {
        localStorage.setItem('auth_token', res.token);
        localStorage.setItem('auth_user', JSON.stringify(res.user));
        setToken(res.token);
        setUser(res.user);
        toast.success(`Welcome back, ${res.user.username}!`);
        return { success: true };
      } else {
        const msg = res?.message || 'Login failed';
        toast.error(msg);
        return { success: false, message: msg };
      }
    } catch (err) {
      const msg = err.message || 'Login error occurred';
      toast.error(msg);
      return { success: false, message: msg };
    }
  };

  const changePassword = async (currentPassword, newPassword) => {
    try {
      const res = await authService.changePassword(currentPassword, newPassword);
      if (res && res.success) {
        toast.success(res.message || 'Password changed successfully!');
        return { success: true };
      } else {
        const msg = res?.message || 'Failed to change password';
        toast.error(msg);
        return { success: false, message: msg };
      }
    } catch (err) {
      const msg = err.message || 'Error changing password';
      toast.error(msg);
      return { success: false, message: msg };
    }
  };

  const value = {
    user,
    token,
    isAuthenticated: !!token && !!user,
    isLoading,
    login,
    logout,
    changePassword,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
