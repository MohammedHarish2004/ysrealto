import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { run, get, all } from '../database/db.js';
import {
  create as createReceipt,
  getAll as getAllReceipts,
  deleteReceipt,
} from '../controllers/receiptController.js';
import {
  getAll as getAllTds,
  updateCertificate,
} from '../controllers/tdsController.js';
import { getFinancialReport } from '../controllers/reportController.js';

describe('Phase 4: Payments, Receipts, 2-Stage TDS & Reports', () => {
  let customerId;
  let ownerId;
  let invoiceId;
  let createdReceiptId;
  let createdTdsId;

  before(async () => {
    // 1. Create a customer
    const cRes = await run(
      `INSERT INTO customers (company_name, address, email, mobile)
       VALUES (?, ?, ?, ?)`,
      ['Test Tenant Inc', 'Main Street, Kannur', 'tenant@example.com', '9876543210']
    );
    customerId = cRes.lastID;

    // 2. Create an owner
    const oRes = await run(
      `INSERT INTO owners (name, invoice_suffix, pan, bank_details)
       VALUES (?, ?, ?, ?)`,
      ['Yaser Test Owner', 'TST' + Date.now().toString().slice(-4), 'FGHIJ5678K', 'Federal Bank A/C: 123456789012 IFSC: FDRL0001234']
    );
    ownerId = oRes.lastID;
    const owner = await get('SELECT * FROM owners WHERE id = ?', [ownerId]);
    const ownerSuffix = owner.invoice_suffix;

    // 3. Create an invoice for ₹10,000 (1,000,000 paise)
    const iRes = await run(
      `INSERT INTO invoices (
        invoice_number, customer_id, owner_id, billing_month, invoice_date, due_date, period_from, period_to, customer_snapshot_json, owner_snapshot_json,
        total_amount_paise, paid_amount_paise, outstanding_amount_paise, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [`INV-999${ownerSuffix}`, customerId, ownerId, '2026-11', '2026-11-01', '2026-11-10', '2026-11-01', '2026-11-30', '{}', '{}', 1000000, 0, 1000000, 'pending']
    );
    invoiceId = iRes.lastID;
  });

  after(async () => {
    // Cleanup test data
    if (createdReceiptId) {
      await run('DELETE FROM payments_receipts WHERE id = ?', [createdReceiptId]);
    }
    if (createdTdsId) {
      await run('DELETE FROM tds_records WHERE id = ?', [createdTdsId]);
    }
    if (invoiceId) {
      await run('DELETE FROM invoices WHERE id = ?', [invoiceId]);
    }
    if (customerId) {
      await run('DELETE FROM customers WHERE id = ?', [customerId]);
    }
    if (ownerId) {
      await run('DELETE FROM owners WHERE id = ?', [ownerId]);
    }
  });

  it('1. Records payment receipt with auto 31.2% TDS and updates invoice balance', async () => {
    // Total settlement: ₹10,000 (1,000,000 paise)
    // TDS 31.2%: ₹3,120 (312,000 paise)
    // Net Received: ₹6,880 (688,000 paise)
    const req = {
      body: {
        customer_id: customerId,
        owner_id: ownerId,
        invoice_id: invoiceId,
        payment_date: '2026-11-15',
        payment_mode: 'Bank Transfer',
        reference_number: 'UTR123456789',
        total_settlement_paise: 1000000,
        amount_received_paise: 688000,
        tds_rate_pct: 31.2,
        tds_amount_paise: 312000,
      },
    };

    let statusCode = 200;
    let jsonResponse = null;
    const res = {
      status: (code) => {
        statusCode = code;
        return res;
      },
      json: (data) => {
        jsonResponse = data;
        return res;
      },
    };

    await createReceipt(req, res);

    assert.strictEqual(statusCode, 201);
    assert.strictEqual(jsonResponse.success, true);
    assert.ok(jsonResponse.data.id);
    assert.ok(jsonResponse.data.receipt_number);
    createdReceiptId = jsonResponse.data.id;

    // Verify invoice balance dropped to 0 and status is paid
    const updatedInvoice = await get('SELECT * FROM invoices WHERE id = ?', [invoiceId]);
    assert.strictEqual(updatedInvoice.paid_amount_paise, 688000);
    assert.strictEqual(updatedInvoice.outstanding_amount_paise, 0);
    assert.strictEqual(updatedInvoice.status, 'paid');
    assert.strictEqual(updatedInvoice.tds_amount_paise, 312000);
  });

  it('2. Automatically creates TDS record in "pending" status and allows transition to "reflected"', async () => {
    const tds = await get('SELECT * FROM tds_records WHERE receipt_id = ?', [createdReceiptId]);
    assert.ok(tds);
    createdTdsId = tds.id;
    assert.ok(/^\d+$/.test(tds.tds_number));
    assert.strictEqual(tds.status, 'pending');
    assert.strictEqual(tds.tds_amount_paise, 312000);
    assert.strictEqual(tds.outstanding_amount_paise, 312000);
    assert.strictEqual(tds.certificate_number, null);

    // Test transition from pending -> reflected
    const { updateStatus } = await import('../controllers/tdsController.js');
    let statusResponse = null;
    await updateStatus(
      { params: { id: createdTdsId }, body: { status: 'reflected' } },
      { status: () => ({ json: () => {} }), json: (data) => { statusResponse = data; } }
    );
    assert.strictEqual(statusResponse.success, true);
    assert.strictEqual(statusResponse.data.status, 'reflected');
  });

  it('3. Entering Certificate Number drops Outstanding TDS to 0 and updates status to "certificate_received"', async () => {
    const req = {
      params: { id: createdTdsId },
      body: {
        certificate_number: 'FORM16A-2026-9999',
        notes: 'Received from IT Portal',
      },
    };

    let jsonResponse = null;
    const res = {
      status: () => res,
      json: (data) => {
        jsonResponse = data;
        return res;
      },
    };

    await updateCertificate(req, res);

    assert.strictEqual(jsonResponse.success, true);
    assert.strictEqual(jsonResponse.data.certificate_number, 'FORM16A-2026-9999');
    assert.strictEqual(jsonResponse.data.status, 'certificate_received');
    assert.strictEqual(jsonResponse.data.outstanding_amount_paise, 0);

    // Verify in database
    const dbTds = await get('SELECT * FROM tds_records WHERE id = ?', [createdTdsId]);
    assert.strictEqual(dbTds.outstanding_amount_paise, 0);
    assert.strictEqual(dbTds.status, 'certificate_received');
    assert.strictEqual(dbTds.certificate_number, 'FORM16A-2026-9999');
  });

  it('4. Financial report aggregates invoices, receipts, and owner distribution', async () => {
    const req = {
      query: {
        owner_id: ownerId,
      },
    };

    let jsonResponse = null;
    const res = {
      status: () => res,
      json: (data) => {
        jsonResponse = data;
        return res;
      },
    };

    await getFinancialReport(req, res);

    assert.strictEqual(jsonResponse.success, true);
    assert.ok(jsonResponse.data.summary);
    assert.strictEqual(jsonResponse.data.summary.totalInvoicedPaise, 1000000);
    assert.strictEqual(jsonResponse.data.summary.totalNetReceivedPaise, 688000);
    assert.strictEqual(jsonResponse.data.summary.totalTdsPaise, 312000);
  });

  it('5. Prevents duplicate payment recording on already paid invoice', async () => {
    // invoiceId is already fully settled from Test 1
    const req = {
      body: {
        customer_id: customerId,
        owner_id: ownerId,
        invoice_id: invoiceId,
        payment_date: '2026-11-18',
        payment_mode: 'Bank Transfer',
        total_settlement_paise: 1000000,
        amount_received_paise: 688000,
        tds_rate_pct: 31.2,
        tds_amount_paise: 312000,
      },
    };

    let statusCode = 200;
    let jsonResponse = null;
    const res = {
      status: (code) => {
        statusCode = code;
        return res;
      },
      json: (data) => {
        jsonResponse = data;
        return res;
      },
    };

    await createReceipt(req, res);

    assert.strictEqual(statusCode, 400);
    assert.strictEqual(jsonResponse.success, false);
    assert.match(jsonResponse.message, /already fully paid/i);
  });
});
