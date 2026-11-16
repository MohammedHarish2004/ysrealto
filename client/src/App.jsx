import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext';
import MainLayout from './layouts/MainLayout';
import Dashboard from './pages/Dashboard';
import OwnersList from './pages/Owners/OwnersList';
import LineItemsList from './pages/LineItems/LineItemsList';
import CustomersList from './pages/Customers/CustomersList';
import MasterLogsList from './pages/MasterLogs/MasterLogsList';
import ModulePlaceholder from './pages/ModulePlaceholder';

export function App() {
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleManualRefresh = () => {
    setIsRefreshing(true);
  };

  return (
    <ToastProvider>
      <BrowserRouter>
        <MainLayout onRefresh={handleManualRefresh} isRefreshing={isRefreshing}>
          <Routes>
            {/* Phase 1: Dashboard */}
            <Route
              path="/"
              element={
                <Dashboard
                  isRefreshing={isRefreshing}
                  setIsRefreshing={setIsRefreshing}
                />
              }
            />

            {/* Phase 2: Master Data (Fully Implemented) */}
            <Route path="/owners" element={<OwnersList />} />
            <Route path="/line-items" element={<LineItemsList />} />
            <Route path="/customers" element={<CustomersList />} />
            <Route path="/logs" element={<MasterLogsList />} />

            {/* Future Phases Placeholders */}
            <Route
              path="/invoices"
              element={
                <ModulePlaceholder
                  moduleName="Rental Invoices"
                  targetPhase="Phase 3: Invoices"
                  description="Generate monthly rental invoices divided equally among active property owners with permanent invoice sequence numbers and PDF generation matching the Y's Rialto format."
                  features={[
                    'Multi-owner invoice split with permanent numbering (e.g., 301-P, 301-S)',
                    'Node-Cron automated and manual monthly invoice generation',
                    'Y\'s Rialto matching PDF generation using PDFKit',
                    'Complete PDF generation and regeneration audit logs',
                  ]}
                />
              }
            />

            <Route
              path="/payments"
              element={
                <ModulePlaceholder
                  moduleName="Payments & Receipts"
                  targetPhase="Phase 4: Payments and Receipts"
                  description="Record full and partial customer remittances, Bank Transfers, TDS deductions, sequential receipt generation, and real-time outstanding balance computation."
                  features={[
                    'Full, partial, and multi-payment recording per invoice',
                    'TDS deduction tracking with automated balance reconciliation',
                    'Sequential receipt numbering and Y\'s Rialto format receipt PDFs',
                    'Strict overpayment validation and permanent payment history',
                  ]}
                />
              }
            />

            <Route
              path="/reports"
              element={
                <ModulePlaceholder
                  moduleName="Financial Reports"
                  targetPhase="Phase 7: Reports and Final Testing"
                  description="Export comprehensive monthly, customer-wise, owner-wise, payment, outstanding, and TDS reports to PDF and Excel formats."
                  features={[
                    'Monthly invoice and collection reports',
                    'Customer-wise and Owner-wise ledger statements',
                    'TDS deduction certificates and report summaries',
                    'Export to professional Excel spreadsheets and PDFs',
                  ]}
                />
              }
            />

            <Route
              path="/settings"
              element={
                <ModulePlaceholder
                  moduleName="Settings & Backups"
                  targetPhase="Phase 6: Settings and Backups"
                  description="Configure billing days, invoice numbering sequence, digital authorized signature upload, SMTP email configuration, and SQLite automated database backups."
                  features={[
                    'Billing day-of-month and due date configuration',
                    'Digital signature upload, preview, and PDF stamp integration',
                    'SMTP email server credentials and test dispatch',
                    'Automated and manual database backup and safe restoration',
                  ]}
                />
              }
            />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </MainLayout>
      </BrowserRouter>
    </ToastProvider>
  );
}

export default App;
