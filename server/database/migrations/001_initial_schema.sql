-- Y's rialto Managing System Initial Schema (Simplified)

-- 1. Owners Table
-- Bank details simplified into a single comprehensive text area
CREATE TABLE IF NOT EXISTS owners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  pan TEXT,
  mobile TEXT,
  email TEXT,
  address TEXT,
  bank_details TEXT, -- Single text area for all bank information
  invoice_suffix TEXT NOT NULL UNIQUE,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. Customers Table
-- Simplified: No contact_person, No gstin
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_name TEXT NOT NULL,
  trade_name TEXT,
  address TEXT NOT NULL,
  email TEXT NOT NULL,
  mobile TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 3. Line Items Table (catalog items like Rent, CMS)
-- Simplified: name and description only, No hsn_sac
CREATE TABLE IF NOT EXISTS line_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 4. Customer Line Items Table (customer recurring amounts in paise)
-- Simplified: customer_id, line_item_id, amount_paise (No custom_description)
CREATE TABLE IF NOT EXISTS customer_line_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  line_item_id INTEGER NOT NULL REFERENCES line_items(id) ON DELETE RESTRICT,
  amount_paise INTEGER NOT NULL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 5. Customer Invoice Numbers (permanent customer invoice base number e.g. 301, 302)
CREATE TABLE IF NOT EXISTS customer_invoice_numbers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL UNIQUE REFERENCES customers(id) ON DELETE RESTRICT,
  base_number INTEGER NOT NULL UNIQUE,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 6. Invoice Sequences (tracks global sequence numbers)
CREATE TABLE IF NOT EXISTS invoice_sequences (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sequence_key TEXT NOT NULL UNIQUE,
  current_value INTEGER NOT NULL DEFAULT 0,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 7. Invoices Table (generated monthly per owner-customer pair)
-- Note: TDS is recorded on payment receipts only, not on the invoice
CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_number TEXT NOT NULL UNIQUE,
  billing_month TEXT NOT NULL,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  owner_id INTEGER NOT NULL REFERENCES owners(id) ON DELETE RESTRICT,
  invoice_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  period_from TEXT NOT NULL,
  period_to TEXT NOT NULL,
  total_amount_paise INTEGER NOT NULL DEFAULT 0,
  paid_amount_paise INTEGER NOT NULL DEFAULT 0,
  outstanding_amount_paise INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'paid', 'partially_paid', 'overdue', 'cancelled'
  generation_type TEXT NOT NULL DEFAULT 'monthly', -- 'monthly' or 'manual'
  email_status TEXT NOT NULL DEFAULT 'unsent', -- 'unsent' (draft), 'sent'
  emailed_at DATETIME,
  last_emailed_to TEXT,
  customer_snapshot_json TEXT NOT NULL,
  owner_snapshot_json TEXT NOT NULL,
  pdf_path TEXT,
  signature_status TEXT NOT NULL DEFAULT 'unsigned', -- 'unsigned', 'signed'
  signed_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 8. Invoice Items Table (snapshot of distributed items)
CREATE TABLE IF NOT EXISTS invoice_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
  line_item_id INTEGER REFERENCES line_items(id),
  item_name TEXT NOT NULL,
  description TEXT,
  original_customer_amount_paise INTEGER NOT NULL,
  allocated_amount_paise INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 9. Payments Table (payment receipts with TDS)
-- TDS deductions are recorded here when payment is received
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  receipt_number TEXT NOT NULL UNIQUE,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
  payment_date TEXT NOT NULL,
  payment_mode TEXT NOT NULL, -- 'Bank Transfer', 'Cash', 'Cheque', 'Other'
  payment_amount_paise INTEGER NOT NULL DEFAULT 0,
  tds_amount_paise INTEGER NOT NULL DEFAULT 0,
  total_credit_paise INTEGER NOT NULL DEFAULT 0, -- payment_amount_paise + tds_amount_paise
  reference_number TEXT,
  notes TEXT,
  receipt_pdf_path TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 10. Settings Table
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 11. Email Logs Table
CREATE TABLE IF NOT EXISTS email_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER REFERENCES customers(id),
  billing_month TEXT,
  recipient_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT,
  attachments_json TEXT,
  status TEXT NOT NULL, -- 'sent', 'failed'
  error_message TEXT,
  sent_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 12. Backup Logs Table
CREATE TABLE IF NOT EXISTS backup_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size_bytes INTEGER,
  backup_type TEXT NOT NULL, -- 'manual', 'automatic'
  status TEXT NOT NULL, -- 'success', 'failed'
  error_message TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 13. Customer Activity Logs Table
CREATE TABLE IF NOT EXISTS customer_activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER REFERENCES customers(id),
  action TEXT NOT NULL,
  details TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 14. Invoice PDF Logs Table
CREATE TABLE IF NOT EXISTS invoice_pdf_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER REFERENCES invoices(id),
  file_path TEXT,
  is_regeneration INTEGER DEFAULT 0,
  status TEXT NOT NULL, -- 'success', 'failed'
  error_message TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 15. Receipt PDF Logs Table
CREATE TABLE IF NOT EXISTS receipt_pdf_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  payment_id INTEGER REFERENCES payments(id),
  file_path TEXT,
  status TEXT NOT NULL, -- 'success', 'failed'
  error_message TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 16. Activity Logs Table (general audit trail)
CREATE TABLE IF NOT EXISTS activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  module TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_id TEXT,
  details TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 17. Monthly Generation Logs Table
CREATE TABLE IF NOT EXISTS monthly_generation_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  billing_month TEXT NOT NULL,
  trigger_type TEXT NOT NULL, -- 'manual', 'automatic'
  total_customers INTEGER DEFAULT 0,
  total_owners INTEGER DEFAULT 0,
  total_invoices_generated INTEGER DEFAULT 0,
  total_amount_paise INTEGER DEFAULT 0,
  status TEXT NOT NULL, -- 'completed', 'failed', 'partial'
  error_message TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance and query optimization
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_invoices_owner ON invoices(owner_id);
CREATE INDEX IF NOT EXISTS idx_invoices_billing_month ON invoices(billing_month);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_due_date ON invoices(due_date);
CREATE INDEX IF NOT EXISTS idx_payments_invoice ON payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payments_date ON payments(payment_date);
CREATE INDEX IF NOT EXISTS idx_cust_lines_customer ON customer_line_items(customer_id);

-- Insert default system settings if they do not exist
INSERT OR IGNORE INTO settings (key, value) VALUES ('app_name', 'Y''s rialto Managing System');
INSERT OR IGNORE INTO settings (key, value) VALUES ('currency', 'INR');
INSERT OR IGNORE INTO settings (key, value) VALUES ('currency_symbol', '₹');
INSERT OR IGNORE INTO settings (key, value) VALUES ('starting_invoice_number', '301');
INSERT OR IGNORE INTO settings (key, value) VALUES ('starting_receipt_number', '1');
INSERT OR IGNORE INTO settings (key, value) VALUES ('default_recipient_email', 'rental@ysrialto.com');
INSERT OR IGNORE INTO settings (key, value) VALUES ('invoice_day_of_month', '24');
INSERT OR IGNORE INTO settings (key, value) VALUES ('due_day_of_month', '10');
INSERT OR IGNORE INTO invoice_sequences (sequence_key, current_value) VALUES ('invoice_number', 300);
INSERT OR IGNORE INTO invoice_sequences (sequence_key, current_value) VALUES ('receipt_number', 0);
