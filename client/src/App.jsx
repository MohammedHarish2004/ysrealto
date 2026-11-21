import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoginPage } from './pages/Auth/LoginPage';
import MainLayout from './layouts/MainLayout';
import Dashboard from './pages/Dashboard';
import OwnersList from './pages/Owners/OwnersList';
import LineItemsList from './pages/LineItems/LineItemsList';
import CustomersList from './pages/Customers/CustomersList';
import MasterLogsList from './pages/MasterLogs/MasterLogsList';
import InvoicesList from './pages/Invoices/InvoicesList';
import SettingsPage from './pages/Settings/SettingsPage';
import { ReceiptsList } from './pages/Receipts/ReceiptsList';
import { TDSList } from './pages/TDS/TDSList';
import { NormalReports } from './pages/Reports/NormalReports';
import { StatementReports } from './pages/Reports/StatementReports';

export function App() {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // Prevent mouse wheel from unintentionally changing number inputs across the app
  useEffect(() => {
    const handleWheel = (e) => {
      if (document.activeElement && document.activeElement.type === 'number') {
        document.activeElement.blur();
      }
    };
    window.addEventListener('wheel', handleWheel, { passive: true });
    return () => window.removeEventListener('wheel', handleWheel);
  }, []);

  const handleManualRefresh = () => {
    setIsRefreshing(true);
    setRefreshKey((prev) => prev + 1);
    window.dispatchEvent(new CustomEvent('app:refresh'));
    setTimeout(() => {
      setIsRefreshing(false);
    }, 600);
  };

  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Login Route */}
            <Route path="/login" element={<LoginPage />} />

            {/* Protected Application Routes */}
            <Route
              path="/*"
              element={
                <ProtectedRoute>
                  <MainLayout onRefresh={handleManualRefresh} isRefreshing={isRefreshing}>
                    <Routes key={refreshKey}>
                      {/* Dashboard */}
                      <Route
                        path="/"
                        element={
                          <Dashboard
                            isRefreshing={isRefreshing}
                            setIsRefreshing={setIsRefreshing}
                          />
                        }
                      />

                      {/* Master Data */}
                      <Route path="/owners" element={<OwnersList />} />
                      <Route path="/line-items" element={<LineItemsList />} />
                      <Route path="/customers" element={<CustomersList />} />
                      <Route path="/logs" element={<MasterLogsList />} />

                      {/* Invoices */}
                      <Route path="/invoices" element={<InvoicesList />} />

                      {/* Payments & Receipts */}
                      <Route path="/receipts" element={<ReceiptsList />} />
                      <Route path="/payments" element={<Navigate to="/receipts" replace />} />

                      {/* 2-Stage TDS Tracking */}
                      <Route path="/tds" element={<TDSList />} />

                      {/* Reports */}
                      <Route path="/reports" element={<Navigate to="/reports/normal" replace />} />
                      <Route path="/reports/normal" element={<NormalReports />} />
                      <Route path="/reports/statements" element={<StatementReports />} />

                      {/* Settings (Signature & Invoicing Config) */}
                      <Route path="/settings" element={<SettingsPage />} />

                      {/* Fallback */}
                      <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                  </MainLayout>
                </ProtectedRoute>
              }
            />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
