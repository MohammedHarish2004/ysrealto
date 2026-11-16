import assert from 'assert';
import { db, get, all, run, exec } from './database/db.js';
import { formatINR, paiseToRupees, rupeesToPaise } from './utils/currency.js';
import app, { startServer } from './app.js';
import http from 'http';

console.log('---------------------------------------------------------');
console.log(" Running Phase 1 Test Suite for Y's Realto Managing System ");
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
    assert.strictEqual(formatINR(1000000), '₹10,000.00', '1,000,000 paise should format to ₹10,000.00');
    assert.strictEqual(formatINR(250000), '₹2,500.00', '250,000 paise should format to ₹2,500.00');
    assert.strictEqual(formatINR(0), '₹0.00', '0 paise should format to ₹0.00');
    assert.strictEqual(rupeesToPaise(10000), 1000000, '₹10,000 should convert to 1,000,000 paise');
    assert.strictEqual(paiseToRupees(1000000), 10000, '1,000,000 paise should convert to 10,000 rupees');
  });

  // 2. Database Foreign Keys & Pragmas
  await asyncTest('Database Configuration - Foreign Keys & Journal Mode', async () => {
    const fkRow = await get('PRAGMA foreign_keys');
    assert.strictEqual(fkRow.foreign_keys, 1, 'Foreign keys must be enabled (PRAGMA foreign_keys = 1)');
    const jmRow = await get('PRAGMA journal_mode');
    assert.ok(['wal', 'memory', 'delete'].includes(jmRow.journal_mode.toLowerCase()), 'Valid SQLite journal mode');
  });

  // 3. Database Schema Verification - All Required Tables Exist
  await asyncTest('Database Schema - Verification of Required Tables', async () => {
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

    assert.strictEqual(owners.count, 0, 'No fake owner records should be inserted');
    assert.strictEqual(customers.count, 0, 'No fake customer records should be inserted');
    assert.strictEqual(invoices.count, 0, 'No fake invoice records should be inserted');
    assert.strictEqual(payments.count, 0, 'No fake payment records should be inserted');
  });

  // 5. Test Express Health & Dashboard Stats API
  await asyncTest('Express API Server - Health Check and Dashboard Stats Response', async () => {
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;

    try {
      // Health endpoint check
      const resHealth = await fetch(`http://localhost:${port}/api/health`);
      assert.strictEqual(resHealth.status, 200, '/api/health should respond with status 200');
      const healthData = await resHealth.json();
      assert.strictEqual(healthData.status, 'ok');
      assert.strictEqual(healthData.database, 'connected');
      assert.strictEqual(healthData.application, "Y's Realto Managing System");

      // Dashboard stats endpoint check
      const resStats = await fetch(`http://localhost:${port}/api/dashboard/stats`);
      assert.strictEqual(resStats.status, 200, '/api/dashboard/stats should respond with status 200');
      const statsData = await resStats.json();
      assert.strictEqual(statsData.success, true);
      
      const { cards, sections, meta } = statsData.data;

      // Check all 9 required dashboard cards are present
      assert.strictEqual(typeof cards.totalOwners, 'number', 'totalOwners card exists');
      assert.strictEqual(typeof cards.totalCustomers, 'number', 'totalCustomers card exists');
      assert.strictEqual(typeof cards.totalInvoicesThisMonth, 'number', 'totalInvoicesThisMonth card exists');
      assert.strictEqual(typeof cards.totalInvoiceAmountPaise, 'number', 'totalInvoiceAmountPaise card exists');
      assert.strictEqual(typeof cards.totalPaymentsReceivedPaise, 'number', 'totalPaymentsReceivedPaise card exists');
      assert.strictEqual(typeof cards.totalOutstandingPaise, 'number', 'totalOutstandingPaise card exists');
      assert.strictEqual(typeof cards.totalTdsPaise, 'number', 'totalTdsPaise card exists');
      assert.strictEqual(typeof cards.pendingInvoices, 'number', 'pendingInvoices card exists');
      assert.strictEqual(typeof cards.overdueInvoices, 'number', 'overdueInvoices card exists');

      // Check empty values are 0
      assert.strictEqual(cards.totalOwners, 0);
      assert.strictEqual(cards.totalCustomers, 0);
      assert.strictEqual(cards.totalInvoicesThisMonth, 0);
      assert.strictEqual(cards.totalInvoiceAmountPaise, 0);
      assert.strictEqual(cards.totalPaymentsReceivedPaise, 0);
      assert.strictEqual(cards.totalOutstandingPaise, 0);
      assert.strictEqual(cards.totalTdsPaise, 0);
      assert.strictEqual(cards.pendingInvoices, 0);
      assert.strictEqual(cards.overdueInvoices, 0);

      // Check 4 required sections exist as arrays
      assert.ok(Array.isArray(sections.recentInvoices), 'recentInvoices section exists');
      assert.ok(Array.isArray(sections.recentPayments), 'recentPayments section exists');
      assert.ok(Array.isArray(sections.upcomingDueDates), 'upcomingDueDates section exists');
      assert.ok(Array.isArray(sections.monthlySummary), 'monthlySummary section exists');

      // Check currency is INR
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
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runTests().catch((e) => {
  console.error('Test runner failure:', e);
  process.exit(1);
});
