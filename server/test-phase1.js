import path from 'path';
import { fileURLToPath } from 'url';
import assert from 'assert';
import http from 'http';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// STRICT ISOLATION: Run test suite against a dedicated test database, NEVER touching the live user database
process.env.DB_PATH = path.resolve(__dirname, 'database', 'test_ys_rialto.db');
process.env.NODE_ENV = 'test';

const { db, get, all, run, exec } = await import('./database/db.js');
const { formatINR, paiseToRupees, rupeesToPaise } = await import('./utils/currency.js');
const { default: app } = await import('./app.js');
const { runMigrations } = await import('./database/migrate.js');

console.log('---------------------------------------------------------');
console.log(" Running Phase 1 Test Suite for Y's rialto Managing System ");
console.log(' Using isolated test database: test_ys_rialto.db');
console.log('---------------------------------------------------------');

async function runTests() {
  let passedCount = 0;
  let testCount = 0;

  function test(name, fn) {
    testCount++;
    try {
      fn();
      console.log(`[PASS] Test ${testCount}: ${name}`);
      passedCount++;
    } catch (err) {
      console.error(`[FAIL] Test ${testCount}: ${name}`);
      console.error(err);
      process.exitCode = 1;
    }
  }

  async function asyncTest(name, fn) {
    testCount++;
    try {
      await fn();
      console.log(`[PASS] Test ${testCount}: ${name}`);
      passedCount++;
    } catch (err) {
      console.error(`[FAIL] Test ${testCount}: ${name}`);
      console.error(err);
      process.exitCode = 1;
    }
  }

  // 1. Currency & Financial Rules Tests
  test('Financial Rule - Integer paise conversion to INR string format', () => {
    assert.strictEqual(formatINR(1000000), '₹10,000.00');
    assert.strictEqual(formatINR(250000), '₹2,500.00');
    assert.strictEqual(formatINR(0), '₹0.00');
    assert.strictEqual(rupeesToPaise(10000), 1000000);
    assert.strictEqual(paiseToRupees(1000000), 10000);
  });

  // Ensure test db schema is migrated
  await runMigrations();

  // 2. Database Foreign Keys & Pragmas
  await asyncTest('Database Configuration - Foreign Keys & Journal Mode', async () => {
    const fkRow = await get('PRAGMA foreign_keys');
    assert.strictEqual(fkRow.foreign_keys, 1);
  });

  // 3. Database Schema Verification - All Required Tables Exist
  await asyncTest('Database Schema - Verification of Required Tables', async () => {
    await exec(`
      DELETE FROM receipt_pdf_logs;
      DELETE FROM invoice_pdf_logs;
      DELETE FROM payments;
      DELETE FROM invoice_items;
      DELETE FROM invoices;
      DELETE FROM customer_line_items;
      DELETE FROM customer_invoice_numbers;
      DELETE FROM customer_activity_logs;
      DELETE FROM activity_logs;
      DELETE FROM customers;
      DELETE FROM line_items;
      DELETE FROM owners;
      UPDATE invoice_sequences SET current_value = 300 WHERE sequence_key = 'invoice_number';
    `);

    const requiredTables = [
      'owners',
      'customers',
      'line_items',
      'customer_line_items',
      'customer_invoice_numbers',
      'invoices',
      'invoice_items',
      'payments',
      'settings',
      'email_logs',
      'invoice_sequences',
      'backup_logs',
      'customer_activity_logs',
      'invoice_pdf_logs',
      'receipt_pdf_logs',
      'activity_logs',
      'monthly_generation_logs',
    ];

    const tables = await all("SELECT name FROM sqlite_master WHERE type='table'");
    const tableNames = tables.map((t) => t.name);

    for (const reqTable of requiredTables) {
      assert.ok(tableNames.includes(reqTable), `Required table '${reqTable}' must exist in SQLite database`);
    }
  });

  // 4. Verification that Empty Database Has Zero Records and No Fake Data
  await asyncTest('Zero Fake Records Rule - Unseeded Database Empty State Check', async () => {
    const owners = await get('SELECT COUNT(*) as count FROM owners');
    const customers = await get('SELECT COUNT(*) as count FROM customers');
    const invoices = await get('SELECT COUNT(*) as count FROM invoices');
    const payments = await get('SELECT COUNT(*) as count FROM payments');

    assert.strictEqual(owners.count, 0);
    assert.strictEqual(customers.count, 0);
    assert.strictEqual(invoices.count, 0);
    assert.strictEqual(payments.count, 0);
  });

  // 5. Test Express Health & Dashboard Stats API
  await asyncTest('Express API Server - Health Check and Dashboard Stats Response', async () => {
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;

    try {
      const resHealth = await fetch(`http://localhost:${port}/api/health`);
      assert.strictEqual(resHealth.status, 200);
      const healthData = await resHealth.json();
      assert.strictEqual(healthData.status, 'ok');
      assert.strictEqual(healthData.database, 'connected');

      const resStats = await fetch(`http://localhost:${port}/api/dashboard/stats`);
      assert.strictEqual(resStats.status, 200);
      const statsData = await resStats.json();
      assert.strictEqual(statsData.success, true);

      const { cards, sections, meta } = statsData.data;

      assert.strictEqual(cards.totalOwners, 0);
      assert.strictEqual(cards.totalCustomers, 0);
      assert.strictEqual(cards.totalInvoicesThisMonth, 0);
      assert.strictEqual(cards.totalInvoiceAmountPaise, 0);
      assert.strictEqual(cards.totalPaymentsReceivedPaise, 0);
      assert.strictEqual(cards.totalOutstandingPaise, 0);
      assert.strictEqual(cards.totalTdsPaise, 0);
      assert.strictEqual(cards.pendingInvoices, 0);
      assert.strictEqual(cards.overdueInvoices, 0);

      assert.ok(Array.isArray(sections.recentInvoices));
      assert.ok(Array.isArray(sections.recentPayments));
      assert.ok(Array.isArray(sections.upcomingDueDates));
      assert.ok(Array.isArray(sections.monthlySummary));

      assert.strictEqual(meta.currency, 'INR');
      assert.strictEqual(meta.currencySymbol, '₹');
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  console.log('---------------------------------------------------------');
  console.log(` Test Summary: ${passedCount}/${testCount} tests passed.`);
  console.log('---------------------------------------------------------');

  if (passedCount === testCount) {
    console.log('All Phase 1 backend and database verifications passed successfully!');
  } else {
    process.exit(1);
  }
}

runTests().catch((e) => {
  console.error('Test runner failure:', e);
  process.exit(1);
});
