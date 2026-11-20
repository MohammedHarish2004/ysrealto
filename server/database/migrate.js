import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import { exec, get, all, run } from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function runMigrations() {
  const migrationsDir = path.resolve(__dirname, 'migrations');
  console.log(`Running database migrations from ${migrationsDir}...`);

  const files = fs.readdirSync(migrationsDir)
    .filter(file => file.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const filePath = path.join(migrationsDir, file);
    const sql = fs.readFileSync(filePath, 'utf-8');
    console.log(`Applying migration: ${file}`);
    await exec(sql);
  }

  // Ensure signature_status columns exist on invoices table
  try {
    await exec("ALTER TABLE invoices ADD COLUMN signature_status TEXT DEFAULT 'unsigned'");
  } catch (e) {
    // Column already exists
  }
  try {
    await exec("ALTER TABLE invoices ADD COLUMN signed_at DATETIME");
  } catch (e) {
    // Column already exists
  }

  // Ensure generation_type column exists on invoices table ('monthly' vs 'manual')
  try {
    await exec("ALTER TABLE invoices ADD COLUMN generation_type TEXT NOT NULL DEFAULT 'monthly'");
  } catch (e) {
    // Column already exists
  }

  // Ensure email tracking columns exist on invoices table ('unsent' vs 'sent')
  try {
    await exec("ALTER TABLE invoices ADD COLUMN email_status TEXT NOT NULL DEFAULT 'unsent'");
  } catch (e) {
    // Column already exists
  }
  try {
    await exec("ALTER TABLE invoices ADD COLUMN emailed_at DATETIME");
  } catch (e) {
    // Column already exists
  }
  try {
    await exec("ALTER TABLE invoices ADD COLUMN last_emailed_to TEXT");
  } catch (e) {
    // Column already exists
  }

  // Ensure TDS tracking columns exist on invoices table
  try {
    await exec("ALTER TABLE invoices ADD COLUMN tds_amount_paise INTEGER DEFAULT 0");
  } catch (e) {}
  try {
    await exec("ALTER TABLE invoices ADD COLUMN tds_refunded_paise INTEGER DEFAULT 0");
  } catch (e) {}
  try {
    await exec("ALTER TABLE invoices ADD COLUMN tds_outstanding_paise INTEGER DEFAULT 0");
  } catch (e) {}

  // Ensure excess_amount_paise exists on payments_receipts table
  try {
    await exec("ALTER TABLE payments_receipts ADD COLUMN excess_amount_paise INTEGER DEFAULT 0");
  } catch (e) {}
  try {
    await exec("ALTER TABLE payments_receipts ADD COLUMN credit_applied_paise INTEGER DEFAULT 0");
  } catch (e) {}

  // Backfill manual generation_type for invoices created manually
  try {
    await run(`
      UPDATE invoices SET generation_type = 'manual'
      WHERE id IN (SELECT entity_id FROM activity_logs WHERE action = 'CREATE_MANUAL')
         OR invoice_number LIKE '%-%'
    `);
  } catch (e) {}

  // Backfill email_status for invoices that have SEND_EMAIL logs
  try {
    await run(`
      UPDATE invoices SET email_status = 'sent'
      WHERE id IN (SELECT entity_id FROM activity_logs WHERE module = 'Invoices' AND action = 'SEND_EMAIL')
    `);
  } catch (e) {}

  // Ensure invoices table has invoice_number TEXT NOT NULL UNIQUE
  try {
    const tableInfo = await get("SELECT sql FROM sqlite_master WHERE type='table' AND name='invoices'");
    if (tableInfo?.sql && !tableInfo.sql.includes('invoice_number TEXT NOT NULL UNIQUE')) {
      console.log('Ensuring invoice_number is strictly UNIQUE in invoices table...');
      await exec('PRAGMA foreign_keys=OFF;');

      await exec(`
        CREATE TABLE invoices_unique (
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
          status TEXT NOT NULL DEFAULT 'pending',
          customer_snapshot_json TEXT NOT NULL,
          owner_snapshot_json TEXT NOT NULL,
          pdf_path TEXT,
          signature_status TEXT NOT NULL DEFAULT 'unsigned',
          signed_at DATETIME,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        INSERT OR IGNORE INTO invoices_unique SELECT id, invoice_number, billing_month, customer_id, owner_id, invoice_date, due_date, period_from, period_to, total_amount_paise, paid_amount_paise, outstanding_amount_paise, status, customer_snapshot_json, owner_snapshot_json, pdf_path, COALESCE(signature_status, 'unsigned'), signed_at, created_at, updated_at FROM invoices;
        DROP TABLE invoices;
        ALTER TABLE invoices_unique RENAME TO invoices;
        CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(customer_id);
        CREATE INDEX IF NOT EXISTS idx_invoices_owner ON invoices(owner_id);
        CREATE INDEX IF NOT EXISTS idx_invoices_billing_month ON invoices(billing_month);
        CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
        CREATE INDEX IF NOT EXISTS idx_invoices_due_date ON invoices(due_date);
      `);

      await exec('PRAGMA foreign_keys=ON;');
      console.log('invoices table successfully updated to invoice_number TEXT NOT NULL UNIQUE.');
    }
  } catch (err) {
    console.error('Migration invoice_number UNIQUE error:', err);
  }

  // Delete deprecated dsc_driver_path setting
  try {
    await run("DELETE FROM settings WHERE key = 'dsc_driver_path'");
  } catch (e) {}

  // Ensure default email & SMTP settings exist in settings table
  try {
    const defaultBody = `Dear Sir/Madam, 

Greetings of the day.

Please find attached the Invoice Copy for your reference.

Kindly request you to arrange the payment on or before the due date mentioned in the invoice.

This is a digitally signed document and does not require any signature.

In case of any query on this invoice, Please contact rental@ysrialto.com duly mentioning the invoice number. 

Kind Reminder: As I am a Non-Resident Indian (NRI), I am required by the Indian Income Tax Act to receive rent payments after the deduction of Tax Deducted at Source (TDS). The current TDS rate for rent paid to an NRI is 31.2%.

Please arrange to pay the monthly rent after deducting this TDS amount. You are responsible for depositing the deducted amount with the Indian government and providing me with the TDS certificate on a quarterly basis.

Thanking you with best regards

Mohammed Yaser Panakkat
Mobile No: +91 9633404080
Whats App No (UAE Contact No) : +97150 4000674`;

    const defaultSubject = "Rental Invoice for {month} from Y's Rialto";

    const smtpSettings = [
      { key: 'smtp_host', value: 'smtp.office365.com' },
      { key: 'smtp_port', value: '587' },
      { key: 'smtp_user', value: 'rental@ysrialto.com' },
      { key: 'smtp_pass', value: 'Welcome@2025' },
      { key: 'smtp_from', value: 'rental@ysrialto.com' },
      { key: 'smtp_from_name', value: "Y's Rialto" },
      { key: 'email_subject_template', value: defaultSubject },
      { key: 'email_body_template', value: defaultBody },
    ];
    for (const s of smtpSettings) {
      await run("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)", [s.key, s.value]);
    }
  } catch (err) {
    console.error('Migration smtp settings error:', err);
  }

  // Ensure default admin user exists
  try {
    const existingAdmin = await get("SELECT id FROM admin_users WHERE username = 'admin'");
    if (!existingAdmin) {
      const passwordHash = bcrypt.hashSync('admin123', 10);
      await run(
        "INSERT INTO admin_users (username, password_hash) VALUES (?, ?)",
        ['admin', passwordHash]
      );
      console.log("Default admin account created: admin / admin123");
    }
  } catch (err) {
    console.error('Migration admin_users seed error:', err);
  }

  console.log('All migrations applied successfully.');
}

// Allow direct execution
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runMigrations()
    .then(() => {
      console.log('Migration completed.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
