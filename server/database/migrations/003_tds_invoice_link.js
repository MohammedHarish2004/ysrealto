import { run, all } from '../db.js';

async function migrate() {
  try {
    await run('PRAGMA foreign_keys = OFF');
    await run('BEGIN TRANSACTION');
    await run(`
      CREATE TABLE IF NOT EXISTS tds_records_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        receipt_id INTEGER REFERENCES payments_receipts(id) ON DELETE SET NULL,
        invoice_id INTEGER REFERENCES invoices(id) ON DELETE CASCADE,
        customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
        owner_id INTEGER NOT NULL REFERENCES owners(id) ON DELETE RESTRICT,
        tds_number TEXT UNIQUE NOT NULL,
        certificate_number TEXT,
        tds_amount_paise INTEGER NOT NULL,
        outstanding_amount_paise INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        certificate_received_at DATETIME,
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await run(`
      INSERT INTO tds_records_new (
        id, receipt_id, invoice_id, customer_id, owner_id, tds_number,
        certificate_number, tds_amount_paise, outstanding_amount_paise,
        status, certificate_received_at, notes, created_at, updated_at
      )
      SELECT 
        id, receipt_id, invoice_id, customer_id, owner_id, tds_number,
        certificate_number, tds_amount_paise, outstanding_amount_paise,
        status, certificate_received_at, notes, created_at, updated_at
      FROM tds_records
    `);
    await run('DROP TABLE tds_records');
    await run('ALTER TABLE tds_records_new RENAME TO tds_records');
    await run('CREATE INDEX IF NOT EXISTS idx_tds_records_customer ON tds_records(customer_id)');
    await run('CREATE INDEX IF NOT EXISTS idx_tds_records_owner ON tds_records(owner_id)');
    await run('CREATE INDEX IF NOT EXISTS idx_tds_records_invoice ON tds_records(invoice_id)');
    await run('CREATE INDEX IF NOT EXISTS idx_tds_records_receipt ON tds_records(receipt_id)');
    await run('CREATE INDEX IF NOT EXISTS idx_tds_records_status ON tds_records(status)');
    await run('COMMIT');
    await run('PRAGMA foreign_keys = ON');
    console.log('Migration to nullable receipt_id in tds_records completed successfully!');
  } catch (err) {
    await run('ROLLBACK');
    console.error('Migration failed:', err);
  }
}

migrate();
