-- =========================================================
-- Phase 4: Payments, Receipts & TDS Management Schema
-- =========================================================

-- 1. Payments & Receipts Table
CREATE TABLE IF NOT EXISTS payments_receipts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  receipt_number TEXT UNIQUE NOT NULL,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  owner_id INTEGER NOT NULL REFERENCES owners(id) ON DELETE RESTRICT,
  invoice_id INTEGER REFERENCES invoices(id) ON DELETE SET NULL,
  payment_date TEXT NOT NULL,
  payment_mode TEXT NOT NULL DEFAULT 'Bank Transfer',
  reference_number TEXT,
  description TEXT,
  total_settlement_paise INTEGER NOT NULL,
  amount_received_paise INTEGER NOT NULL,
  tds_rate_pct REAL NOT NULL DEFAULT 31.2,
  tds_amount_paise INTEGER NOT NULL DEFAULT 0,
  pdf_path TEXT,
  email_status TEXT NOT NULL DEFAULT 'unsent',
  emailed_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_payments_receipts_customer ON payments_receipts(customer_id);
CREATE INDEX IF NOT EXISTS idx_payments_receipts_owner ON payments_receipts(owner_id);
CREATE INDEX IF NOT EXISTS idx_payments_receipts_invoice ON payments_receipts(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payments_receipts_date ON payments_receipts(payment_date);

-- 2. TDS Records Table (Two-Stage Lifecycle: reflected -> certificate_received)
CREATE TABLE IF NOT EXISTS tds_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  receipt_id INTEGER NOT NULL REFERENCES payments_receipts(id) ON DELETE CASCADE,
  invoice_id INTEGER REFERENCES invoices(id) ON DELETE SET NULL,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  owner_id INTEGER NOT NULL REFERENCES owners(id) ON DELETE RESTRICT,
  tds_number TEXT UNIQUE NOT NULL,
  certificate_number TEXT,
  tds_amount_paise INTEGER NOT NULL,
  outstanding_amount_paise INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'reflected', -- 'reflected' or 'certificate_received'
  certificate_received_at DATETIME,
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_tds_records_customer ON tds_records(customer_id);
CREATE INDEX IF NOT EXISTS idx_tds_records_owner ON tds_records(owner_id);
CREATE INDEX IF NOT EXISTS idx_tds_records_receipt ON tds_records(receipt_id);
CREATE INDEX IF NOT EXISTS idx_tds_records_status ON tds_records(status);

-- 3. Default Sequences & Settings
INSERT OR IGNORE INTO settings (key, value) VALUES ('starting_receipt_number', '101');
INSERT OR IGNORE INTO settings (key, value) VALUES ('starting_tds_number', '1');
INSERT OR IGNORE INTO settings (key, value) VALUES ('default_tds_rate', '31.2');
