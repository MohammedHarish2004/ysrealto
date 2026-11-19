import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext';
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
import { ReportsList } from './pages/Reports/ReportsList';

export function App() {
  const [isRefreshing, setIsRefreshing] = useState(false);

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
  };

  return (
    <ToastProvider>
      <BrowserRouter>
        <MainLayout onRefresh={handleManualRefresh} isRefreshing={isRefreshing}>
          <Routes>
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
            <Route path="/reports" element={<ReportsList />} />

            {/* Settings (Signature & Invoicing Config) */}
            <Route path="/settings" element={<SettingsPage />} />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </MainLayout>
      </BrowserRouter>
    </ToastProvider>
  );
}

export default App;
