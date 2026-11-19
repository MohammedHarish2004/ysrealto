-- =========================================================
-- Phase 4 Enhancement: Credits & Excess Payment Schema
-- =========================================================

CREATE TABLE IF NOT EXISTS bank_credits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  owner_id INTEGER NOT NULL REFERENCES owners(id) ON DELETE RESTRICT,
  receipt_id INTEGER REFERENCES payments_receipts(id) ON DELETE SET NULL,
  credit_amount_paise INTEGER NOT NULL,
  used_amount_paise INTEGER NOT NULL DEFAULT 0,
  balance_amount_paise INTEGER NOT NULL,
  source_type TEXT NOT NULL DEFAULT 'excess_payment', -- 'excess_payment', 'round_off', 'advance'
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_bank_credits_customer ON bank_credits(customer_id);
CREATE INDEX IF NOT EXISTS idx_bank_credits_owner ON bank_credits(owner_id);
CREATE INDEX IF NOT EXISTS idx_bank_credits_receipt ON bank_credits(receipt_id);
