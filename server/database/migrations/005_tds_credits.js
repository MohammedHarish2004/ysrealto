import { exec, all } from '../db.js';

export async function runMigration() {
  console.log('Running 005_tds_credits migration...');

  await exec(`
    CREATE TABLE IF NOT EXISTS tds_credits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      credit_number TEXT UNIQUE,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
      owner_id INTEGER NOT NULL REFERENCES owners(id) ON DELETE RESTRICT,
      tds_record_id INTEGER REFERENCES tds_records(id) ON DELETE SET NULL,
      invoice_id INTEGER REFERENCES invoices(id) ON DELETE SET NULL,
      credit_amount_paise INTEGER NOT NULL,
      used_amount_paise INTEGER NOT NULL DEFAULT 0,
      balance_amount_paise INTEGER NOT NULL,
      source_type TEXT NOT NULL DEFAULT 'excess_tds',
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_tds_credits_customer ON tds_credits(customer_id);
    CREATE INDEX IF NOT EXISTS idx_tds_credits_owner ON tds_credits(owner_id);
    CREATE INDEX IF NOT EXISTS idx_tds_credits_tds_record ON tds_credits(tds_record_id);
  `);

  // Check columns on tds_records
  const tdsCols = await all('PRAGMA table_info(tds_records)');
  const colNames = new Set(tdsCols.map((c) => c.name));

  if (!colNames.has('tds_date')) {
    await exec('ALTER TABLE tds_records ADD COLUMN tds_date TEXT');
  }
  if (!colNames.has('excess_amount_paise')) {
    await exec('ALTER TABLE tds_records ADD COLUMN excess_amount_paise INTEGER NOT NULL DEFAULT 0');
  }
  if (!colNames.has('credit_used_paise')) {
    await exec('ALTER TABLE tds_records ADD COLUMN credit_used_paise INTEGER NOT NULL DEFAULT 0');
  }
  if (!colNames.has('applied_amount_paise')) {
    await exec('ALTER TABLE tds_records ADD COLUMN applied_amount_paise INTEGER NOT NULL DEFAULT 0');
  }
  if (!colNames.has('payment_mode')) {
    await exec("ALTER TABLE tds_records ADD COLUMN payment_mode TEXT DEFAULT 'TDS Deduction'");
  }

  console.log('005_tds_credits migration completed successfully');
}

runMigration().catch(console.error);
