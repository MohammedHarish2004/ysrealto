import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext';
import MainLayout from './layouts/MainLayout';
import Dashboard from './pages/Dashboard';
import ModulePlaceholder from './pages/ModulePlaceholder';

export function App() {
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleManualRefresh = () => {
    // Triggers refresh state which triggers Dashboard refetch
    setIsRefreshing(true);
  };

  return (
    <ToastProvider>
      <BrowserRouter>
        <MainLayout onRefresh={handleManualRefresh} isRefreshing={isRefreshing}>
          <Routes>
            {/* Phase 1: Dashboard (Fully Implemented) */}
            <Route
              path="/"
              element={
                <Dashboard
                  isRefreshing={isRefreshing}
                  setIsRefreshing={setIsRefreshing}
                />
              }
            />

            {/* Future Phases: Professional Status Placeholders */}
            <Route
              path="/owners"
              element={
                <ModulePlaceholder
                  moduleName="Owners Management"
                  targetPhase="Phase 2: Master Data"
                  description="Manage property co-owners with single bank details text area, PAN, address, mobile, email, and customizable invoice suffixes."
                  features={[
                    'Comprehensive bank details (Account, Bank, Branch, IFSC, IBAN/SWIFT) in a single text area',
                    'Unique invoice suffix assignment for each owner',
                    'Activate and deactivate owners with snapshot protection',
                    'Guaranteed historical invoice integrity upon owner changes',
                  ]}
                />
              }
            />

            <Route
              path="/line-items"
              element={
                <ModulePlaceholder
                  moduleName="Line Items Catalog"
                  targetPhase="Phase 2: Master Data"
                  description="Reusable catalog of billing heads such as Rent, Common Area Maintenance (CMS), and descriptions."
                  features={[
                    'Catalog of billing line items (Name and Description)',
                    'Item search, activation, and deactivation',
                  ]}
                />
              }
            />

            <Route
              path="/customers"
              element={
                <ModulePlaceholder
                  moduleName="Customer Management"
                  targetPhase="Phase 2: Master Data"
                  description="Manage tenant companies, address, email, mobile, recurring line item amounts, live multi-owner equal distribution preview, and activity logs."
                  features={[
                    'Multiple monthly line items with amounts in INR',
                    'Live multi-owner equal distribution calculation preview',
                    'Integer paise exact split with remainder reconciliation on final owner',
                    'Customer activity audit trails',
                  ]}
                />
              }
            />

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
              path="/logs"
              element={
                <ModulePlaceholder
                  moduleName="Master Logs & Audit Trail"
                  targetPhase="Phase 2+ & Phase 7"
                  description="Complete immutable system activity logs, customer activity logs, invoice generation logs, and PDF generation history."
                  features={[
                    'Complete audit log of all database mutations and actions',
                    'Customer revision history snapshots',
                    'Monthly batch invoice generation execution reports',
                    'PDF generation, download, and email dispatch audit records',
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

            {/* Fallback route */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </MainLayout>
      </BrowserRouter>
    </ToastProvider>
  );
}

export default App;
