import path from 'path';
import { fileURLToPath } from 'url';
import assert from 'assert';
import http from 'http';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// STRICT ISOLATION: Run test suite against a dedicated test database, NEVER touching the live user database
process.env.DB_PATH = path.resolve(__dirname, 'database', 'test_ys_rialto.db');
process.env.NODE_ENV = 'test';

const { db, get, all, run } = await import('./database/db.js');
const { formatINR, paiseToRupees, rupeesToPaise, numberToWordsINR } = await import('./utils/currency.js');
const { default: app } = await import('./app.js');
const { runMigrations } = await import('./database/migrate.js');

console.log('---------------------------------------------------------');
console.log(" Running Phase 3 Test Suite for Y's Rialto Managing System ");
console.log(' Testing Invoices, PDF Generation & Signature Config');
console.log('---------------------------------------------------------');

let passedCount = 0;
let testCount = 0;

const test = async (name, fn) => {
  testCount++;
  try {
    await fn();
    console.log(`[PASS] Test ${testCount}: ${name}`);
    passedCount++;
  } catch (err) {
    console.error(`[FAIL] Test ${testCount}: ${name}`);
    console.error(err);
  }
};

async function runTests() {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    // 1. Verify Indian Number to Words Conversion
    await test('Currency & Number to Words in INR', async () => {
      assert.strictEqual(numberToWordsINR(1258500), 'Indian Rupee Twelve Thousand Five Hundred Eighty-Five Only');
      assert.strictEqual(numberToWordsINR(1500000), 'Indian Rupee Fifteen Thousand Only');
      assert.strictEqual(numberToWordsINR(5000000), 'Indian Rupee Fifty Thousand Only');
      assert.strictEqual(numberToWordsINR(300000), 'Indian Rupee Three Thousand Only');
    });

    // 2. Signature Configuration API
    await test('Signature Config - GET & PUT /settings', async () => {
      const getRes = await fetch(`${baseUrl}/settings`);
      const getData = await getRes.json();
      assert.strictEqual(getData.success, true);
      assert.strictEqual(getData.data.dsc_signer_name, 'MOHAMMED MAAZIN YASER');

      const putRes = await fetch(`${baseUrl}/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dsc_signer_name: 'MOHAMMED MAAZIN YASER',
          dsc_mode: 'visual_stamp',
          dsc_location: 'Kannur, Kerala, India',
        }),
      });
      const putData = await putRes.json();
      assert.strictEqual(putData.success, true);
      assert.strictEqual(putData.data.dsc_mode, 'visual_stamp');
    });

    // 3. Setup test data in test db: 5 active owners and 1 active customer with Rent & CMS
    await test('Setup Seed Data for Monthly Invoice Generation', async () => {
      // Ensure migrations
      await runMigrations(db);

      // Clean test tables in correct foreign-key dependency order
      await run('DELETE FROM invoice_pdf_logs');
      await run('DELETE FROM invoice_items');
      await run('DELETE FROM invoices');
      await run('DELETE FROM customer_line_items');
      await run('DELETE FROM customer_invoice_numbers');
      await run('DELETE FROM customer_activity_logs');
      await run('DELETE FROM customers');
      await run('DELETE FROM owners');
      await run('DELETE FROM line_items');

      // Create line items
      const rent = await run("INSERT INTO line_items (name, description) VALUES ('Rent for the Month', 'HSN/SAC: 997212')");
      const cms = await run("INSERT INTO line_items (name, description) VALUES ('Common Area Maintenance', 'HSN/SAC: 998729')");

      // Create 5 active owners
      const suffixes = ['P', 'S', 'M', 'H', 'Y'];
      const names = [
        'Mohammed Yaser Panakkat',
        'Shahla Mohammed Yaser',
        'Mohammed Maazin Yaser',
        'Haaziq Mohammed Yaser',
        'Yaamin Mohammed Yaser',
      ];

      for (let i = 0; i < 5; i++) {
        await run(
          `INSERT INTO owners (name, pan, mobile, email, address, bank_details, invoice_suffix, is_active)
           VALUES (?, 'ABCDE1234F', '9633404080', 'rental@ysrialto.com', 'Kannur, Kerala', 'A/C 12345678', ?, 1)`,
          [names[i], suffixes[i]]
        );
      }

      // Create 1 active customer: Total ₹15,000 (Rent: ₹10,000, CMS: ₹5,000)
      const cust = await run(
        `INSERT INTO customers (company_name, address, email, mobile, is_active)
         VALUES ('Test Tenant Corp', 'First Floor, Ys Rialto, Kannur', 'tenant@corp.com', '9847000000', 1)`
      );

      await run('INSERT INTO customer_invoice_numbers (customer_id, base_number) VALUES (?, 301)', [cust.lastID]);

      await run('INSERT INTO customer_line_items (customer_id, line_item_id, amount_paise) VALUES (?, ?, 1000000)', [
        cust.lastID,
        rent.lastID,
      ]);
      await run('INSERT INTO customer_line_items (customer_id, line_item_id, amount_paise) VALUES (?, ?, 500000)', [
        cust.lastID,
        cms.lastID,
      ]);

      const count = await get('SELECT COUNT(*) as c FROM owners WHERE is_active = 1');
      assert.strictEqual(count.c, 5);
    });

    // 4. Generate Monthly Invoices for October 2026
    await test('Generate Monthly Invoices Engine - 5 Owners Split', async () => {
      const res = await fetch(`${baseUrl}/invoices/generate-monthly`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          billing_month: '2026-10',
          invoice_date: '2026-10-24',
          due_date: '2026-11-10',
          apply_signature: true,
        }),
      });

      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.strictEqual(data.data.total_generated, 5); // 1 customer * 5 owners = 5 invoices
      assert.strictEqual(data.data.total_amount_paise, 1500000); // Exactly ₹15,000

      // Each owner must get ₹3,000 (₹15,000 / 5)
      for (const inv of data.data.invoices) {
        assert.strictEqual(inv.total_amount_paise, 300000); // ₹3,000.00
        assert.ok(/^301[A-Z0-9]+$/.test(inv.invoice_number), 'Invoice number must be 301Suffix (e.g. 301H)');
        assert.ok(inv.pdf_path.includes('Oct_2026.pdf'), 'PDF filename must contain short month and year');
        assert.ok(inv.pdf_path);
        assert.ok(fs.existsSync(inv.pdf_path), 'PDF file must exist on disk');
        const stats = fs.statSync(inv.pdf_path);
        assert.ok(stats.size > 1000, 'PDF size must be greater than 1KB');
      }
    });

    // 5. Duplicate Generation Protection (One month only one time will generate)
    await test('Duplicate Invoice Generation Protection', async () => {
      const res = await fetch(`${baseUrl}/invoices/generate-monthly`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          billing_month: '2026-10',
        }),
      });

      const data = await res.json();
      assert.strictEqual(res.status, 400);
      assert.strictEqual(data.success, false);
      assert.ok(data.message.includes('already been generated'));
    });

    // 6. Invoices List & PDF Streaming
    await test('Invoices List & PDF Stream Verification', async () => {
      const listRes = await fetch(`${baseUrl}/invoices?billing_month=2026-10`);
      const listData = await listRes.json();
      assert.strictEqual(listData.success, true);
      assert.strictEqual(listData.data.length, 5);

      const firstInvoice = listData.data[0];
      const pdfRes = await fetch(`${baseUrl}/invoices/${firstInvoice.id}/pdf`);
      assert.strictEqual(pdfRes.status, 200);
      assert.strictEqual(pdfRes.headers.get('content-type'), 'application/pdf');
      const buffer = await pdfRes.arrayBuffer();
      assert.ok(buffer.byteLength > 1000, 'Streamed PDF buffer must be valid');
    });

    // 7. Token Status & Batch Sign Flow
    await test('PROXKey USB Token Status & Batch Sign Flow', async () => {
      const tokenRes = await fetch(`${baseUrl}/invoices/token-status`);
      const tokenData = await tokenRes.json();
      assert.strictEqual(tokenData.success, true);
      assert.ok('connected' in tokenData);

      // Call batch sign
      const signRes = await fetch(`${baseUrl}/invoices/batch-sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ billing_month: '2026-10' }),
      });
      const signData = await signRes.json();
      if (tokenData.connected) {
        assert.strictEqual(signData.success, true);
        assert.strictEqual(signData.signed_count, 5);
      } else {
        assert.strictEqual(signData.success, false);
        assert.ok(signData.message.includes('USB token is not plugged in'));
      }
    });

    await test('Test 8: Bulk Delete Invoices API', async () => {
      const invRes = await fetch(`${baseUrl}/invoices?billing_month=2026-10`);
      const invData = await invRes.json();
      assert.strictEqual(invData.success, true);
      assert.ok(invData.data.length >= 2);
      const idsToDelete = [invData.data[0].id, invData.data[1].id];

      const delRes = await fetch(`${baseUrl}/invoices/bulk-delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoice_ids: idsToDelete }),
      });
      const delData = await delRes.json();
      assert.strictEqual(delData.success, true);
      assert.strictEqual(delData.deleted_count, 2);

      const checkRes = await fetch(`${baseUrl}/invoices?billing_month=2026-10`);
      const checkData = await checkRes.json();
      assert.strictEqual(checkData.data.length, invData.data.length - 2);
    });

    // 9. Manual Invoice Creation with Editable Name and Master Locked Description
    await test('Manual Invoice Creation with Master Locked Description', async () => {
      // Get an owner, customer and line item
      const [cRes, oRes, liRes] = await Promise.all([
        fetch(`${baseUrl}/customers`).then(r => r.json()),
        fetch(`${baseUrl}/owners`).then(r => r.json()),
        fetch(`${baseUrl}/line-items`).then(r => r.json()),
      ]);

      const testCust = cRes.data[0];
      const testOwner = oRes.data[0];
      const testItem = liRes.data[0];

      const res = await fetch(`${baseUrl}/invoices/manual`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_id: testCust.id,
          owner_id: testOwner.id,
          billing_month: '2026-11',
          invoice_date: '2026-11-16',
          due_date: '2026-11-16',
          period_from: '2026-11-01',
          period_to: '2026-11-30',
          apply_signature: false,
          items: [
            {
              line_item_id: testItem.id,
              item_name: 'Custom Rent For November', // Edited name
              description: 'IGNORED USER INPUT', // Attempted edit should be locked to master
              amount: 15000,
            },
          ],
        }),
      });

      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(data.data.id);

      // Verify created invoice details
      const invDetailRes = await fetch(`${baseUrl}/invoices/${data.data.id}`);
      const invDetail = await invDetailRes.json();
      assert.strictEqual(invDetail.success, true);
      assert.strictEqual(invDetail.data.items.length, 1);
      // Item name was edited:
      assert.strictEqual(invDetail.data.items[0].item_name, 'Custom Rent For November');
      // Description is locked to master description (NOT 'IGNORED USER INPUT'):
      assert.strictEqual(invDetail.data.items[0].description, testItem.description);
      assert.strictEqual(invDetail.data.total_amount_paise, 1500000);
      assert.strictEqual(invDetail.data.invoice_number, `301${testOwner.invoice_suffix}`);
      assert.ok(invDetail.data.pdf_path.includes('Nov_2026.pdf'), 'PDF filename must contain month and year');

      // Test auto-increment for same customer, owner & month without error
      const secondRes = await fetch(`${baseUrl}/invoices/manual`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_id: testCust.id,
          owner_id: testOwner.id,
          billing_month: '2026-11',
          items: [{ line_item_id: testItem.id, item_name: 'Supplementary Rent', amount: 5000 }],
        }),
      });
      const secondData = await secondRes.json();
      assert.strictEqual(secondRes.status, 200);
      assert.strictEqual(secondData.success, true);
      assert.strictEqual(secondData.data.invoice_number, `302${testOwner.invoice_suffix}`);
      assert.ok(secondData.data.pdf_path.includes('Nov_2026.pdf'));
    });

    // 10. Email Preview API endpoint check
    await test('Email Preview API & Template Verification', async () => {
      const allInvs = await (await fetch(`${baseUrl}/invoices`)).json();
      const firstInv = allInvs.data[0];
      assert.ok(firstInv, 'An invoice must exist for email preview test');

      const previewRes = await fetch(`${baseUrl}/invoices/${firstInv.id}/email-preview`);
      assert.strictEqual(previewRes.status, 200);
      const previewData = await previewRes.json();
      assert.strictEqual(previewData.success, true);
      assert.strictEqual(previewData.data.from, 'rental@ysrialto.com');
      assert.ok(previewData.data.subject.startsWith('Rental Invoice for'));
      assert.ok(previewData.data.subject.endsWith("from Y's Rialto"));
      assert.ok(previewData.data.body.includes('Dear Sir/Madam,'));
      assert.ok(previewData.data.body.includes('Tax Deducted at Source (TDS)'));
      assert.ok(previewData.data.body.includes('Mohammed Yaser Panakkat'));
      assert.ok(previewData.data.attachment_filename.endsWith('.pdf'));
    });

  } finally {
    await new Promise((resolve) => server.close(resolve));
    // Clean up test PDFs created during test run so they don't leave artifacts
    const testStorageDir = path.resolve(__dirname, 'storage', 'invoices', '2026');
    if (fs.existsSync(testStorageDir)) {
      try {
        fs.rmSync(testStorageDir, { recursive: true, force: true });
      } catch (e) {}
    }
  }

  console.log('---------------------------------------------------------');
  console.log(` Test Summary: ${passedCount}/${testCount} Phase 3 tests passed.`);
  console.log('---------------------------------------------------------');

  if (passedCount === testCount) {
    console.log('All Phase 3 Invoices & Signature verifications passed successfully!');
  } else {
    process.exit(1);
  }
}

runTests().catch((e) => {
  console.error('Test runner failure:', e);
  process.exit(1);
});
