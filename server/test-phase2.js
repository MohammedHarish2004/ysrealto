import path from 'path';
import { fileURLToPath } from 'url';
import assert from 'assert';
import http from 'http';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// STRICT ISOLATION: Run test suite against a dedicated test database, NEVER touching the live user database
process.env.DB_PATH = path.resolve(__dirname, 'database', 'test_ys_rialto.db');
process.env.NODE_ENV = 'test';

const { db, get, all, run, exec } = await import('./database/db.js');
const { calculateDistribution } = await import('./utils/distribution.js');
const { formatINR, paiseToRupees, rupeesToPaise } = await import('./utils/currency.js');
const { default: app } = await import('./app.js');
const { runMigrations } = await import('./database/migrate.js');

console.log('---------------------------------------------------------');
console.log(" Running Phase 2 Test Suite for Y's rialto Managing System ");
console.log(' Using isolated test database: test_ys_rialto.db');
console.log('---------------------------------------------------------');

async function runTests() {
  let passedCount = 0;
  let testCount = 0;

  async function test(name, fn) {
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

  // Ensure test db schema is migrated
  await runMigrations();

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://localhost:${port}/api`;

  try {
    // Clean test data before testing
    await exec(`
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

    // 1. Line Items CRUD
    let rentItemId = null;
    let cmsItemId = null;

    await test('Line Items - Create Rent & CMS items', async () => {
      const res1 = await fetch(`${baseUrl}/line-items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Rent', description: 'Monthly Commercial Rental Charges' }),
      });
      const data1 = await res1.json();
      assert.strictEqual(data1.success, true);
      rentItemId = data1.data.id;

      const res2 = await fetch(`${baseUrl}/line-items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'CMS', description: 'Common Area Maintenance Charges' }),
      });
      const data2 = await res2.json();
      assert.strictEqual(data2.success, true);
      cmsItemId = data2.data.id;

      // Duplicate name rejection check
      const resDup = await fetch(`${baseUrl}/line-items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Rent', description: 'Duplicate item' }),
      });
      assert.strictEqual(resDup.status, 400, 'Duplicate line item name must be rejected');
    });

    // 2. Owners CRUD with Single Bank Details Text Area
    const ownerIds = [];
    const ownerSuffixes = ['P', 'S', 'M', 'H', 'Y'];

    await test('Owners - Create 5 Active Co-Owners with Bank Details Text Area & Unique Suffixes', async () => {
      const ownerNames = [
        'Pradeep Kumar',
        'Shahla Mohammed Yaser',
        'Mohammed Maazin Yaser',
        'Haaziq Mohammed Yaser',
        'Yaser Mohammed',
      ];

      for (let i = 0; i < 5; i++) {
        const res = await fetch(`${baseUrl}/owners`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: ownerNames[i],
            invoice_suffix: ownerSuffixes[i],
            pan: `ABCDE123${i}F`,
            mobile: `984700000${i}`,
            email: `owner${i + 1}@ysrialto.com`,
            address: 'Thana, Kannur - 670012, Kerala, India',
            bank_details: `Account Name: ${ownerNames[i]}\nAccount No: 36170206006000${i}\nBank: Union Bank of India\nIFSC: UBIN0536172\nIBAN/SWIFT: UBININBBKNR`,
            is_active: 1,
          }),
        });

        const data = await res.json();
        assert.strictEqual(data.success, true);
        assert.strictEqual(data.data.invoice_suffix, ownerSuffixes[i]);
        assert.ok(data.data.bank_details.includes(`Account Name: ${ownerNames[i]}`));
        ownerIds.push(data.data.id);
      }
    });

    // 3. Customers CRUD & Separate Line Item Changes in Logs
    let customerAId = null;

    await test('Customers - Register Customer and Verify Line-by-Line Amount Changes in Activity Logs', async () => {
      // Create Customer
      const resA = await fetch(`${baseUrl}/customers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company_name: 'Arun Sebastian',
          trade_name: 'Sebastian Infotech',
          address: "45/90, 2nd Floor, Y's Rialto, Kannur, Thana - 670012, Kerala",
          email: 'arun@sebastian.com',
          mobile: '9847112233',
          line_items: [
            { line_item_id: rentItemId, amount_paise: 5000000 }, // ₹50,000
            { line_item_id: cmsItemId, amount_paise: 500000 },   // ₹5,000
          ],
        }),
      });
      const dataA = await resA.json();
      assert.strictEqual(dataA.success, true);
      customerAId = dataA.data.id;

      // Update Customer - change Rent from ₹50,000 to ₹55,000, and change Mobile
      const updateRes = await fetch(`${baseUrl}/customers/${customerAId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company_name: 'Arun Sebastian',
          trade_name: 'Sebastian Infotech',
          address: "45/90, 2nd Floor, Y's Rialto, Kannur, Thana - 670012, Kerala",
          email: 'arun@sebastian.com',
          mobile: '09871235135', // Changed mobile
          line_items: [
            { line_item_id: rentItemId, amount_paise: 5500000 }, // Changed Rent: ₹55,000
            { line_item_id: cmsItemId, amount_paise: 500000 },   // CMS unchanged: ₹5,000
          ],
        }),
      });
      const updateData = await updateRes.json();
      assert.strictEqual(updateData.success, true);

      // Verify log contains the exact line item change and mobile change separately
      const logsRes = await fetch(`${baseUrl}/logs/customer/${customerAId}`);
      const logsData = await logsRes.json();
      assert.ok(logsData.data.length >= 2);

      const latestLog = logsData.data[0];
      const details = JSON.parse(latestLog.details);
      assert.ok(details.message.includes('Rent: ₹50,000.00 ➔ ₹55,000.00 (+₹5,000.00)'));
      assert.ok(details.message.includes('Mobile: 09871235135'));
      // Verify CMS is also shown separately
      assert.ok(details.message.includes('CMS: ₹5,000.00'));
    });

    // 4. Equal Multi-Owner Distribution
    await test('Distribution Rule - 5 Owners Equal Split', async () => {
      const activeOwners = await all('SELECT id, name, invoice_suffix FROM owners WHERE is_active = 1 ORDER BY invoice_suffix ASC');
      assert.strictEqual(activeOwners.length, 5);

      const lineItems = [
        { line_item_id: rentItemId, item_name: 'Rent', amount_paise: 1000000 }, // ₹10,000
        { line_item_id: cmsItemId, item_name: 'CMS', amount_paise: 500000 },    // ₹5,000
      ];

      const dist = calculateDistribution(lineItems, activeOwners);
      assert.strictEqual(dist.activeOwnerCount, 5);
      assert.strictEqual(dist.originalTotalPaise, 1500000);
      assert.strictEqual(dist.totalDistributedPaise, 1500000);
      assert.strictEqual(dist.isBalanced, true);

      for (const ownerAlloc of dist.ownerAllocations) {
        assert.strictEqual(ownerAlloc.totalPaise, 300000);
      }
    });

    // 5. Delete Log Endpoint Verification
    await test('Delete Log API - Delete single customer activity log', async () => {
      const logsRes = await fetch(`${baseUrl}/logs/customer/${customerAId}`);
      const logsData = await logsRes.json();
      const firstLogId = logsData.data[0].id;

      const delRes = await fetch(`${baseUrl}/logs/customer-log/${firstLogId}`, { method: 'DELETE' });
      const delData = await delRes.json();
      assert.strictEqual(delData.success, true);

      const afterRes = await fetch(`${baseUrl}/logs/customer/${customerAId}`);
      const afterData = await afterRes.json();
      assert.strictEqual(afterData.data.some((l) => l.id === firstLogId), false);
    });

    // 6. Clear All Master Activity Logs
    await test('Clear All Master Activity Logs - DELETE /logs/activity/all', async () => {
      // Fetch current master logs
      const logsRes = await fetch(`${baseUrl}/logs/activity`);
      const logsData = await logsRes.json();
      assert.strictEqual(logsData.success, true);
      assert.ok(logsData.data.length > 0, 'Expected existing master activity logs');

      // Clear all
      const clearRes = await fetch(`${baseUrl}/logs/activity/all`, { method: 'DELETE' });
      const clearData = await clearRes.json();
      assert.strictEqual(clearData.success, true);

      // Verify empty
      const afterRes = await fetch(`${baseUrl}/logs/activity`);
      const afterData = await afterRes.json();
      assert.strictEqual(afterData.success, true);
      assert.strictEqual(afterData.data.length, 0);
    });

  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  console.log('---------------------------------------------------------');
  console.log(` Test Summary: ${passedCount}/${testCount} Phase 2 tests passed.`);
  console.log('---------------------------------------------------------');

  if (passedCount === testCount) {
    console.log('All Phase 2 master data and protection verifications passed successfully!');
  } else {
    process.exit(1);
  }
}

runTests().catch((e) => {
  console.error('Test runner failure:', e);
  process.exit(1);
});
