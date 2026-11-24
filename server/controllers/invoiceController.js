import { all, get, run } from '../database/db.js';
import { logActivity } from '../utils/logger.js';
import { calculateDistribution } from '../utils/distribution.js';
import { generateInvoicePDF } from '../utils/pdfGenerator.js';
import { checkUsbTokenPresent, checkUsbTokenPresentDetailed } from '../utils/tokenDetector.js';
import { signPdfWithProxKey } from '../utils/cryptoPdfSigner.js';
import { sendEmail, getSmtpSettings } from '../utils/emailService.js';
import { config } from '../config/index.js';
import { generateNextTdsNumber } from './receiptController.js';
import fs from 'fs';
import path from 'path';

// Helper to get digital signature settings
const getDscSettings = async () => {
  const rows = await all("SELECT key, value FROM settings WHERE key LIKE 'dsc_%'");
  const map = {
    dsc_signer_name: 'MOHAMMED MAAZIN YASER',
    dsc_designation: 'Authorized Signatory',
    dsc_location: 'Kannur, Kerala, India',
    dsc_reason: 'Rental Invoice Authentication',
    dsc_mode: 'proxkey_token',
    dsc_show_green_tick: 'true',
  };
  for (const r of rows) {
    map[r.key] = r.value;
  }
  return map;
};

// GET /api/invoices/token-status - Check if PROXKey USB token is plugged in
export const getTokenStatus = async (req, res) => {
  try {
    const tokenInfo = await checkUsbTokenPresentDetailed();
    res.json({
      success: true,
      connected: !!tokenInfo.connected,
      provider: tokenInfo.details || 'Watchdata PROXKey (WDIND USB CCID Key)',
      signer: 'MOHAMMED MAAZIN YASER',
    });
  } catch (error) {
    res.json({
      success: true,
      connected: false,
      error: error.message,
    });
  }
};

// Helper to get global starting sequence number from settings
export const getStartingInvoiceNumber = async () => {
  const row = await get("SELECT value FROM settings WHERE key = 'starting_invoice_number'");
  if (row && row.value && !isNaN(Number(row.value)) && Number(row.value) > 0) {
    return parseInt(row.value, 10);
  }
  return 301;
};

// Helper to get the next available sequential invoice number for a specific owner
export const getNextInvoiceNumberForOwner = async (ownerSuffix, excludeInvoiceId = null) => {
  const baseStart = await getStartingInvoiceNumber();
  const rows = await all(
    "SELECT invoice_number FROM invoices WHERE (invoice_number LIKE ? OR invoice_number LIKE ?)" + (excludeInvoiceId ? " AND id != ?" : ""),
    excludeInvoiceId ? [`%${ownerSuffix}`, `%_${ownerSuffix}`, excludeInvoiceId] : [`%${ownerSuffix}`, `%_${ownerSuffix}`]
  );

  let maxNum = baseStart - 1;
  for (const r of rows) {
    const match = String(r.invoice_number).match(/^(\d+)/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }

  let nextNum = Math.max(baseStart, maxNum + 1);
  let invoiceNumber = `${nextNum}${ownerSuffix}`;
  while (await get("SELECT id FROM invoices WHERE invoice_number = ? OR invoice_number = ?", [invoiceNumber, `${nextNum}_${ownerSuffix}`])) {
    nextNum++;
    invoiceNumber = `${nextNum}${ownerSuffix}`;
  }

  return { nextNum, invoiceNumber };
};

// GET /api/invoices/next-number?owner_id=X - Preview next available invoice number for an owner
export const getNextInvoiceNumberPreview = async (req, res) => {
  try {
    const { owner_id } = req.query;
    if (!owner_id) {
      return res.status(400).json({ success: false, message: 'owner_id is required' });
    }
    const owner = await get('SELECT id, name, invoice_suffix FROM owners WHERE id = ?', [owner_id]);
    if (!owner) {
      return res.status(404).json({ success: false, message: 'Owner not found' });
    }

    const { nextNum, invoiceNumber } = await getNextInvoiceNumberForOwner(owner.invoice_suffix);
    res.json({
      success: true,
      data: {
        owner_id: owner.id,
        owner_name: owner.name,
        suffix: owner.invoice_suffix,
        next_number: nextNum,
        invoice_number: invoiceNumber,
      },
    });
  } catch (error) {
    console.error('Error getting next invoice number:', error);
    res.status(500).json({ success: false, message: 'Failed to get next invoice number', error: error.message });
  }
};

// GET /api/invoices/monthly-preview?billing_month=YYYY-MM - Preview all invoice numbers to be generated
export const getMonthlyPreview = async (req, res) => {
  try {
    const { billing_month } = req.query;
    const activeOwners = await all('SELECT id, name, invoice_suffix FROM owners WHERE is_active = 1 ORDER BY id ASC');
    const activeCustomers = await all('SELECT id, company_name FROM customers WHERE is_active = 1 ORDER BY id ASC');
    const baseStart = await getStartingInvoiceNumber();

    // Map each owner to their next starting sequence number
    const ownerNextMap = {};
    for (const owner of activeOwners) {
      const rows = await all(
        'SELECT invoice_number FROM invoices WHERE invoice_number LIKE ? OR invoice_number LIKE ?',
        [`%${owner.invoice_suffix}`, `%_${owner.invoice_suffix}`]
      );
      let maxNum = baseStart - 1;
      for (const r of rows) {
        const match = String(r.invoice_number).match(/^(\d+)/);
        if (match) {
          const n = parseInt(match[1], 10);
          if (n > maxNum) maxNum = n;
        }
      }
      ownerNextMap[owner.id] = Math.max(baseStart, maxNum + 1);
    }

    const usedNumbers = new Set();
    const previewList = [];

    for (const customer of activeCustomers) {
      const customerInvoices = [];
      for (const owner of activeOwners) {
        let existing = null;
        if (billing_month) {
          existing = await get(
            "SELECT id, invoice_number FROM invoices WHERE customer_id = ? AND owner_id = ? AND billing_month = ? AND generation_type = 'monthly'",
            [customer.id, owner.id, billing_month]
          );
        }

        if (existing) {
          customerInvoices.push({
            owner_id: owner.id,
            owner_name: owner.name,
            suffix: owner.invoice_suffix,
            invoice_number: existing.invoice_number,
            already_exists: true,
          });
        } else {
          let num = ownerNextMap[owner.id];
          let invNum = `${num}${owner.invoice_suffix}`;
          while (
            usedNumbers.has(invNum) ||
            (await get('SELECT id FROM invoices WHERE invoice_number = ? OR invoice_number = ?', [invNum, `${num}_${owner.invoice_suffix}`]))
          ) {
            num++;
            invNum = `${num}${owner.invoice_suffix}`;
          }
          usedNumbers.add(invNum);
          ownerNextMap[owner.id] = num + 1;

          customerInvoices.push({
            owner_id: owner.id,
            owner_name: owner.name,
            suffix: owner.invoice_suffix,
            invoice_number: invNum,
            already_exists: false,
          });
        }
      }

      previewList.push({
        customer_id: customer.id,
        customer_name: customer.company_name,
        invoices: customerInvoices,
      });
    }

    res.json({
      success: true,
      data: previewList,
    });
  } catch (error) {
    console.error('Error generating monthly preview:', error);
    res.status(500).json({ success: false, message: 'Failed to generate monthly preview', error: error.message });
  }
};

// GET /api/invoices - List invoices with filtering
export const getInvoices = async (req, res) => {
  try {
    const {
      billing_month,
      customer_id,
      owner_id,
      status,
      search,
      generation_type,
      email_status,
      invoice_date,
      from_date,
      to_date,
      page,
      limit,
    } = req.query;

    const todayStr = new Date().toISOString().split('T')[0];

    // Mark invoices with 0 outstanding balance as paid
    await run(
      `UPDATE invoices 
       SET status = 'paid', updated_at = CURRENT_TIMESTAMP 
       WHERE status != 'paid' AND status != 'cancelled' AND outstanding_amount_paise = 0 AND paid_amount_paise > 0`
    );

    // Automatically synchronize overdue status for all unpaid invoices whose due_date has passed
    await run(
      `UPDATE invoices 
       SET status = 'overdue', updated_at = CURRENT_TIMESTAMP 
       WHERE status IN ('pending', 'partial') AND due_date < ? AND outstanding_amount_paise > 0`,
      [todayStr]
    );

    // Revert to pending if due_date is on or after today and invoice is completely unpaid
    await run(
      `UPDATE invoices 
       SET status = 'pending', updated_at = CURRENT_TIMESTAMP 
       WHERE status = 'overdue' AND due_date >= ? AND paid_amount_paise = 0`,
      [todayStr]
    );

    let sql = `
      SELECT 
        i.*,
        (SELECT GROUP_CONCAT(item_name, ';;') FROM invoice_items WHERE invoice_id = i.id) AS item_names_concat,
        (SELECT pr.id FROM payments_receipts pr WHERE pr.invoice_id = i.id LIMIT 1) AS linked_receipt_id,
        (SELECT pr.receipt_number FROM payments_receipts pr WHERE pr.invoice_id = i.id LIMIT 1) AS linked_receipt_number,
        COALESCE((SELECT SUM(tr.applied_amount_paise) FROM tds_records tr WHERE tr.invoice_id = i.id), 0) AS tds_paid_paise,
        MAX(0, i.tds_amount_paise - COALESCE((SELECT SUM(tr.applied_amount_paise) FROM tds_records tr WHERE tr.invoice_id = i.id), 0)) AS calculated_tds_outstanding_paise,
        c.company_name AS customer_company_name,
        c.email AS customer_email,
        o.name AS owner_name,
        o.invoice_suffix AS owner_suffix
      FROM invoices i
      JOIN customers c ON i.customer_id = c.id
      JOIN owners o ON i.owner_id = o.id
      WHERE 1=1
    `;
    const params = [];

    if (billing_month) {
      sql += ' AND i.billing_month = ?';
      params.push(billing_month);
    }
    if (invoice_date) {
      sql += ' AND i.invoice_date = ?';
      params.push(invoice_date);
    }
    if (from_date) {
      sql += ' AND i.invoice_date >= ?';
      params.push(from_date);
    }
    if (to_date) {
      sql += ' AND i.invoice_date <= ?';
      params.push(to_date);
    }
    if (customer_id) {
      sql += ' AND i.customer_id = ?';
      params.push(customer_id);
    }
    if (owner_id) {
      sql += ' AND i.owner_id = ?';
      params.push(owner_id);
    }
    if (status && status !== 'all') {
      if (status === 'partially_paid' || status === 'partial') {
        sql += ` AND (
          i.status = 'partial' OR i.status = 'partially_paid'
          OR (
            (i.paid_amount_paise > 0 OR (SELECT COUNT(*) FROM tds_records tr WHERE tr.invoice_id = i.id) > 0)
            AND NOT (
              i.paid_amount_paise >= (i.total_amount_paise - COALESCE(i.tds_amount_paise, 0))
              AND COALESCE((SELECT SUM(tr.applied_amount_paise) FROM tds_records tr WHERE tr.invoice_id = i.id), 0) >= COALESCE(i.tds_amount_paise, 0)
            )
          )
        )`;
      } else if (status === 'paid') {
        sql += ` AND (
          i.status = 'paid'
          OR (
            i.paid_amount_paise >= (i.total_amount_paise - COALESCE(i.tds_amount_paise, 0))
            AND COALESCE((SELECT SUM(tr.applied_amount_paise) FROM tds_records tr WHERE tr.invoice_id = i.id), 0) >= COALESCE(i.tds_amount_paise, 0)
          )
        )`;
      } else if (status === 'pending') {
        sql += ` AND (
          (i.status = 'pending' OR i.status IS NULL)
          AND (i.paid_amount_paise = 0 OR i.paid_amount_paise IS NULL)
          AND COALESCE((SELECT SUM(tr.applied_amount_paise) FROM tds_records tr WHERE tr.invoice_id = i.id), 0) = 0
        )`;
      } else {
        sql += ' AND i.status = ?';
        params.push(status);
      }
    }
    if (generation_type && generation_type !== 'all') {
      sql += ' AND i.generation_type = ?';
      params.push(generation_type);
    }
    if (email_status && email_status !== 'all') {
      if (email_status === 'unsent') {
        sql += " AND (i.email_status = 'unsent' OR i.email_status IS NULL OR i.email_status = '')";
      } else {
        sql += ' AND i.email_status = ?';
        params.push(email_status);
      }
    }
    if (search) {
      sql += ' AND (i.invoice_number LIKE ? OR c.company_name LIKE ? OR c.email LIKE ? OR o.name LIKE ?)';
      const s = `%${search}%`;
      params.push(s, s, s, s);
    }

    sql += ' ORDER BY i.id DESC';

    const invoices = await all(sql, params);

    invoices.forEach((inv) => {
      inv.tds_outstanding_paise = inv.calculated_tds_outstanding_paise;
      const rentReq = (inv.total_amount_paise || 0) - (inv.tds_amount_paise || 0);
      const isRentPaid = (inv.paid_amount_paise || 0) >= rentReq && rentReq > 0;
      const isTdsPaid = (inv.tds_paid_paise || 0) >= (inv.tds_amount_paise || 0) && (inv.tds_amount_paise || 0) > 0;
      if (isRentPaid && isTdsPaid) {
        inv.status = 'paid';
      } else if ((inv.paid_amount_paise || 0) > 0 || (inv.tds_paid_paise || 0) > 0 || (inv.tds_refunded_paise || 0) > 0) {
        inv.status = 'partial';
      }
    });

    // Calculate summary statistics across all filtered records
    const stats = {
      totalInvoices: invoices.length,
      totalAmountPaise: invoices.reduce((sum, inv) => sum + (inv.total_amount_paise || 0), 0),
      paidAmountPaise: invoices.reduce((sum, inv) => sum + (inv.paid_amount_paise || 0), 0),
      outstandingAmountPaise: invoices.reduce((sum, inv) => sum + (inv.outstanding_amount_paise || 0), 0),
      sentCount: invoices.filter((inv) => inv.email_status === 'sent').length,
      unsentCount: invoices.filter((inv) => inv.email_status !== 'sent').length,
    };

    // Pagination logic
    const total = invoices.length;
    const isAll = String(limit).toLowerCase() === 'all' || (!page && !limit);
    const limitNum = isAll ? total : Math.max(1, parseInt(limit, 10) || 25);
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const totalPages = isAll || total === 0 ? 1 : Math.ceil(total / limitNum);

    const startIndex = (pageNum - 1) * limitNum;
    const pagedInvoices = isAll ? invoices : invoices.slice(startIndex, startIndex + limitNum);

    res.json({
      success: true,
      data: pagedInvoices,
      pagination: {
        total,
        page: isAll ? 1 : pageNum,
        limit: limitNum,
        totalPages,
      },
      stats,
    });
  } catch (error) {
    console.error('Error fetching invoices:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve invoices', error: error.message });
  }
};

// GET /api/invoices/:id - Get single invoice with line items and snapshots
export const getInvoiceById = async (req, res) => {
  try {
    const { id } = req.params;
    const todayStr = new Date().toISOString().split('T')[0];

    // Synchronize overdue status if due date has passed
    await run(
      `UPDATE invoices 
       SET status = 'overdue', updated_at = CURRENT_TIMESTAMP 
       WHERE id = ? AND status = 'pending' AND due_date < ? AND (outstanding_amount_paise > 0 OR total_amount_paise > 0)`,
      [id, todayStr]
    );

    const invoice = await get(
      `SELECT 
        i.*,
        c.company_name AS customer_company_name,
        o.name AS owner_name,
        o.invoice_suffix AS owner_suffix
      FROM invoices i
      JOIN customers c ON i.customer_id = c.id
      JOIN owners o ON i.owner_id = o.id
      WHERE i.id = ?`,
      [id]
    );

    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    // Parse snapshots
    let customerSnapshot = {};
    let ownerSnapshot = {};
    try {
      customerSnapshot = JSON.parse(invoice.customer_snapshot_json);
      ownerSnapshot = JSON.parse(invoice.owner_snapshot_json);
    } catch (e) {
      console.error('Error parsing invoice snapshots:', e);
    }

    // Get line items
    const items = await all('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id ASC', [id]);

    // Check if PDF file exists on disk
    let pdfExists = false;
    if (invoice.pdf_path && fs.existsSync(invoice.pdf_path)) {
      pdfExists = true;
    }

    res.json({
      success: true,
      data: {
        ...invoice,
        customer_snapshot: customerSnapshot,
        owner_snapshot: ownerSnapshot,
        items,
        pdf_exists: pdfExists,
      },
    });
  } catch (error) {
    console.error('Error fetching invoice details:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve invoice details', error: error.message });
  }
};

// POST /api/invoices/generate-monthly - Generate monthly invoices for all active customers
export const generateMonthlyInvoices = async (req, res) => {
  // Track whether client is still connected (SSE can drop mid-stream)
  let clientDisconnected = false;
  req.on('close', () => { clientDisconnected = true; });

  const safeSend = (data) => {
    if (clientDisconnected || res.writableEnded) return;
    try { res.write(`data: ${JSON.stringify(data)}\n\n`); } catch (e) { /* client gone */ }
  };

  try {
    const {
      billing_month, // e.g. "2026-10"
      invoice_date,  // e.g. "2026-10-24"
      due_date,      // e.g. "2026-11-10"
      period_from,   // e.g. "2026-10-01"
      period_to,     // e.g. "2026-10-31"
      apply_signature = true,
    } = req.body;

    const isStream = req.query.stream === 'true' || req.headers.accept === 'text/event-stream';
    if (isStream) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();
    }

    const returnError = (msg) => {
      if (isStream) {
        safeSend({ error: true, message: msg });
        try { res.end(); } catch (e) { /* already closed */ }
        return;
      }
      return res.status(400).json({ success: false, message: msg });
    };

    if (!billing_month || !/^\d{4}-\d{2}$/.test(billing_month)) {
      return returnError('Invalid billing month format. Please use YYYY-MM (e.g. 2026-10)');
    }

    // Fetch active owners
    const activeOwners = await all('SELECT * FROM owners WHERE is_active = 1 ORDER BY id ASC');
    if (activeOwners.length === 0) {
      return returnError('Cannot generate invoices: No active owners found.');
    }

    // Fetch active customers
    const activeCustomers = await all('SELECT * FROM customers WHERE is_active = 1 ORDER BY id ASC');
    if (activeCustomers.length === 0) {
      return returnError('Cannot generate invoices: No active customers found.');
    }

    // Compute default dates if not provided
    const [yearStr, monthStr] = billing_month.split('-');
    const yearNum = Number(yearStr);
    const monthNum = Number(monthStr);

    const todayStr = new Date().toISOString().split('T')[0];
    const defaultInvDate = invoice_date || todayStr;
    const nextMonthDate = new Date(yearNum, monthNum, 10);
    const defaultDueDate = due_date || `${nextMonthDate.getFullYear()}-${String(nextMonthDate.getMonth() + 1).padStart(2, '0')}-10`;

    // Period from & to (1st of month to last day: 30 or 31)
    const defaultPeriodFrom = period_from || `${billing_month}-01`;
    const lastDayOfMonth = new Date(yearNum, monthNum, 0).getDate();
    const defaultPeriodTo = period_to || `${billing_month}-${String(lastDayOfMonth).padStart(2, '0')}`;

    // Check if USB Token is plugged in
    const isTokenConnected = await checkUsbTokenPresent();
    const signatureStatus = (apply_signature && isTokenConnected) ? 'signed' : 'unsigned';
    const signedTimestamp = signatureStatus === 'signed' ? new Date().toISOString() : null;

    // Get Digital Signature settings
    const dscSettings = await getDscSettings();
    dscSettings.is_signed = signatureStatus === 'signed';

    // Total expected regular monthly invoices (active customers x active owners, e.g. 6 x 5 = 30)
    const totalExpectedInvoices = activeCustomers.length * activeOwners.length;

    // Validate month has not been fully generated before by monthly engine (checks generation_type = 'monthly')
    const existingMonthlyInvoices = await get(
      "SELECT count(*) AS count FROM invoices WHERE billing_month = ? AND generation_type = 'monthly'",
      [billing_month]
    );
    if (existingMonthlyInvoices && existingMonthlyInvoices.count >= totalExpectedInvoices && totalExpectedInvoices > 0) {
      return returnError(`Monthly invoices for ${billing_month} have already been generated (${existingMonthlyInvoices.count}/${totalExpectedInvoices} invoices exist). To create an additional individual invoice, use the Create Invoice button.`);
    }

    // Pre-calculate exact number of invoices to be generated in this run
    let totalToGenerate = 0;
    for (const customer of activeCustomers) {
      const existing = await all(
        "SELECT owner_id FROM invoices WHERE customer_id = ? AND billing_month = ? AND generation_type = 'monthly'",
        [customer.id, billing_month]
      );
      const existingOwnerIds = new Set(existing.map((inv) => inv.owner_id));
      for (const owner of activeOwners) {
        if (!existingOwnerIds.has(owner.id)) {
          totalToGenerate++;
        }
      }
    }

    if (totalToGenerate === 0) {
      return returnError(`All ${totalExpectedInvoices} monthly invoices for ${billing_month} have already been generated.`);
    }

    if (isStream) {
      safeSend({
        current: 0,
        total: totalToGenerate,
        percent: 0,
        statusText: `0 of ${totalToGenerate}`,
        message: `Starting invoice generation: 0 of ${totalToGenerate} invoices...`,
      });
    }

    const generatedInvoices = [];
    const skippedCustomers = [];
    let totalGeneratedAmountPaise = 0;

    // Track next sequence number for each active owner (strictly sequence-based, never tied to customer)
    const baseStart = await getStartingInvoiceNumber();
    const ownerNextMap = {};
    for (const owner of activeOwners) {
      const rows = await all(
        'SELECT invoice_number FROM invoices WHERE invoice_number LIKE ? OR invoice_number LIKE ?',
        [`%${owner.invoice_suffix}`, `%_${owner.invoice_suffix}`]
      );
      let maxNum = baseStart - 1;
      for (const r of rows) {
        const match = String(r.invoice_number).match(/^(\d+)/);
        if (match) {
          const n = parseInt(match[1], 10);
          if (n > maxNum) maxNum = n;
        }
      }
      ownerNextMap[owner.id] = Math.max(baseStart, maxNum + 1);
    }

    for (const customer of activeCustomers) {
      // 1. Check which monthly owner invoices already exist for this customer in this billing_month
      const existing = await all(
        "SELECT id, owner_id, invoice_number FROM invoices WHERE customer_id = ? AND billing_month = ? AND generation_type = 'monthly'",
        [customer.id, billing_month]
      );
      const existingOwnerIds = new Set(existing.map((inv) => inv.owner_id));

      if (existingOwnerIds.size >= activeOwners.length) {
        skippedCustomers.push({
          customerId: customer.id,
          customerName: customer.company_name,
          reason: `All ${existingOwnerIds.size} monthly owner invoices already exist for ${billing_month}`,
        });
        continue;
      }

      // 2. Fetch recurring line items for this customer
      const custLineItems = await all(
        `SELECT cli.*, li.name AS item_name, li.description AS description, li.description AS item_description
         FROM customer_line_items cli
         JOIN line_items li ON cli.line_item_id = li.id
         WHERE cli.customer_id = ? AND cli.amount_paise > 0
         ORDER BY cli.id ASC`,
        [customer.id]
      );

      if (custLineItems.length === 0) {
        skippedCustomers.push({
          customerId: customer.id,
          customerName: customer.company_name,
          reason: 'No recurring line items assigned',
        });
        continue;
      }

      // 3. Calculate distribution per line item across active owners
      const dist = calculateDistribution(custLineItems, activeOwners);

      // 4. Generate 1 invoice per active owner
      const shortMonthName = new Date(yearNum, monthNum - 1, 1).toLocaleString('en-US', { month: 'short' });
      const fullMonthName = new Date(yearNum, monthNum - 1, 1).toLocaleString('en-US', { month: 'long' });

      for (const allocData of dist.ownerAllocations) {
        if (!allocData || allocData.totalPaise <= 0) continue;

        const owner = activeOwners.find((o) => o.id === allocData.ownerId);
        if (!owner) continue;

        // Skip if this owner already has a monthly invoice for this customer in this month
        if (existingOwnerIds.has(owner.id)) continue;

        // Sequence number allocation: strictly sequential per owner (e.g. 301H, 301S without underscore)
        let currentNumber = ownerNextMap[owner.id];
        let invoiceNumber = `${currentNumber}${owner.invoice_suffix}`;
        while (await get('SELECT id FROM invoices WHERE invoice_number = ? OR invoice_number = ?', [invoiceNumber, `${currentNumber}_${owner.invoice_suffix}`])) {
          currentNumber++;
          invoiceNumber = `${currentNumber}${owner.invoice_suffix}`;
        }
        ownerNextMap[owner.id] = currentNumber + 1;

        const customerSnapshot = {
          id: customer.id,
          company_name: customer.company_name,
          trade_name: customer.trade_name,
          address: customer.address,
          email: customer.email,
          mobile: customer.mobile,
          sequence_number: currentNumber,
        };

        const ownerSnapshot = {
          id: owner.id,
          name: owner.name,
          pan: owner.pan,
          mobile: owner.mobile,
          email: owner.email,
          address: owner.address,
          bank_details: owner.bank_details,
          invoice_suffix: owner.invoice_suffix,
        };

        const initialStatus = (defaultDueDate < todayStr) ? 'overdue' : 'pending';
        const tdsRateSetting = await get("SELECT value FROM settings WHERE key = 'default_tds_rate'");
        const tdsRatePct = parseFloat(tdsRateSetting?.value || '31.2');
        const tdsAmountPaise = Math.round(allocData.totalPaise * (tdsRatePct / 100));

        // Insert invoice
        const invoiceInsert = await run(
          `INSERT INTO invoices (
            invoice_number,
            billing_month,
            generation_type,
            customer_id,
            owner_id,
            invoice_date,
            due_date,
            period_from,
            period_to,
            total_amount_paise,
            paid_amount_paise,
            outstanding_amount_paise,
            tds_amount_paise,
            tds_outstanding_paise,
            tds_refunded_paise,
            status,
            signature_status,
            signed_at,
            customer_snapshot_json,
            owner_snapshot_json,
            created_at,
            updated_at
          ) VALUES (?, ?, 'monthly', ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 0, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
          [
            invoiceNumber,
            billing_month,
            customer.id,
            owner.id,
            defaultInvDate,
            defaultDueDate,
            defaultPeriodFrom,
            defaultPeriodTo,
            allocData.totalPaise,
            allocData.totalPaise,
            tdsAmountPaise,
            tdsAmountPaise,
            initialStatus,
            signatureStatus,
            signedTimestamp,
            JSON.stringify(customerSnapshot),
            JSON.stringify(ownerSnapshot),
          ]
        );

        const newInvoiceId = invoiceInsert.lastID;

        // Note: TDS records are NOT auto-created on invoice creation.
        // They are only created when the user explicitly clicks "Record TDS".

        // Format items for insertion and PDF: dynamic month/year in title, and description below it
        const formattedItems = allocData.items.map((it) => {
          let title = it.itemName;
          if (title.toLowerCase().includes('rent')) {
            title = `Rent for the Month of ${fullMonthName} ${yearNum}`;
          } else if (
            title.toLowerCase().includes('common area') ||
            title.toLowerCase().includes('maintenance') ||
            title.toLowerCase().includes('cms') ||
            title.toLowerCase().includes('cam')
          ) {
            title = `Common Area Maintenance Charges for Month of ${fullMonthName} ${yearNum}`;
          }

          return {
            line_item_id: it.lineItemId,
            item_name: title,
            description: it.description || it.item_description || '',
            original_customer_amount_paise: it.originalPaise,
            allocated_amount_paise: it.allocatedPaise,
          };
        });

        // Insert invoice line items
        for (const it of formattedItems) {
          await run(
            `INSERT INTO invoice_items (
              invoice_id,
              line_item_id,
              item_name,
              description,
              original_customer_amount_paise,
              allocated_amount_paise
            ) VALUES (?, ?, ?, ?, ?, ?)`,
            [
              newInvoiceId,
              it.line_item_id,
              it.item_name,
              it.description,
              it.original_customer_amount_paise,
              it.allocated_amount_paise,
            ]
          );
        }

        // Generate PDF matching Y's Rialto format
        let pdfPath = null;
        try {
          const genResult = await generateInvoicePDF(
            {
              invoice_number: invoiceNumber,
              invoice_date: defaultInvDate,
              due_date: defaultDueDate,
              period_from: defaultPeriodFrom,
              period_to: defaultPeriodTo,
              billing_month,
              total_amount_paise: allocData.totalPaise,
              customer_snapshot: customerSnapshot,
              owner_snapshot: ownerSnapshot,
              items: formattedItems,
              signature_status: signatureStatus,
              signed_at: signedTimestamp,
            },
            dscSettings
          );
          pdfPath = String(genResult);
          const widgetRect = genResult.widgetRect;

          if (signatureStatus === 'signed') {
            const rawPdfBuffer = fs.readFileSync(pdfPath);
            const signedPdfBuffer = await signPdfWithProxKey(rawPdfBuffer, {
              name: dscSettings.dsc_signer_name,
              location: dscSettings.dsc_location,
              reason: dscSettings.dsc_reason,
              widgetRect,
            });
            fs.writeFileSync(pdfPath, signedPdfBuffer);
          }

          await run('UPDATE invoices SET pdf_path = ? WHERE id = ?', [pdfPath, newInvoiceId]);

          await run(
            `INSERT INTO invoice_pdf_logs (invoice_id, file_path, is_regeneration, status)
             VALUES (?, ?, 0, 'success')`,
            [newInvoiceId, pdfPath]
          );
        } catch (pdfErr) {
          console.error(`Error generating PDF for invoice ${invoiceNumber}:`, pdfErr);
          await run(
            `INSERT INTO invoice_pdf_logs (invoice_id, file_path, is_regeneration, status, error_message)
             VALUES (?, ?, 0, 'failed', ?)`,
            [newInvoiceId, null, pdfErr.message]
          );
        }

        generatedInvoices.push({
          id: newInvoiceId,
          invoice_number: invoiceNumber,
          customer_name: customer.company_name,
          owner_name: owner.name,
          total_amount_paise: allocData.totalPaise,
          pdf_path: pdfPath,
        });

        totalGeneratedAmountPaise += allocData.totalPaise;

        if (isStream) {
          const currentCount = generatedInvoices.length;
          const pct = totalToGenerate > 0 ? Math.round((currentCount / totalToGenerate) * 100) : 100;
          safeSend({
            current: currentCount,
            total: totalToGenerate,
            percent: pct,
            statusText: `${currentCount} of ${totalToGenerate}`,
            invoiceNumber: invoiceNumber,
            customerName: customer.company_name,
            ownerName: owner.name,
            message: `Generated #${invoiceNumber} for ${customer.company_name} (${owner.name}) - ${currentCount} of ${totalToGenerate}`,
          });
        }
      }
    }

    // Log in monthly_generation_logs
    await run(
      `INSERT INTO monthly_generation_logs (
        billing_month,
        trigger_type,
        total_customers,
        total_owners,
        total_invoices_generated,
        total_amount_paise,
        status
      ) VALUES (?, 'manual', ?, ?, ?, ?, 'completed')`,
      [
        billing_month,
        activeCustomers.length,
        activeOwners.length,
        generatedInvoices.length,
        totalGeneratedAmountPaise,
      ]
    );

    if (isStream) {
      safeSend({
        done: true,
        success: true,
        current: generatedInvoices.length,
        total: totalToGenerate,
        percent: 100,
        statusText: `${generatedInvoices.length} of ${totalToGenerate}`,
        message: `Generated all ${generatedInvoices.length} invoices successfully for ${billing_month}`,
        data: {
          billing_month,
          total_generated: generatedInvoices.length,
          total_amount_paise: totalGeneratedAmountPaise,
          invoices: generatedInvoices,
          skipped: skippedCustomers,
        },
      });
      return res.end();
    }

    res.json({
      success: true,
      message: `Generated ${generatedInvoices.length} invoices successfully for ${billing_month}`,
      data: {
        billing_month,
        total_generated: generatedInvoices.length,
        total_amount_paise: totalGeneratedAmountPaise,
        invoices: generatedInvoices,
        skipped: skippedCustomers,
      },
    });
  } catch (error) {
    console.error('Error generating monthly invoices:', error);
    const isStream = req.query.stream === 'true' || req.headers.accept === 'text/event-stream';
    if (isStream) {
      safeSend({ error: true, message: error.message || 'Failed to generate monthly invoices' });
      try { res.end(); } catch (e) { /* already closed */ }
      return;
    }
    res.status(500).json({ success: false, message: 'Failed to generate monthly invoices', error: error.message });
  }
};

// POST /api/invoices/manual - Generate a single manual invoice
export const createManualInvoice = async (req, res) => {
  try {
    const {
      customer_id,
      owner_id,
      billing_month,
      invoice_date,
      due_date,
      period_from,
      period_to,
      items = [],
      apply_signature = false,
    } = req.body || {};

    if (!customer_id || !owner_id || !billing_month) {
      return res.status(400).json({
        success: false,
        message: 'Customer, Owner, and Billing Month are required',
      });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'At least one line item is required',
      });
    }

    // Fetch customer & owner
    const customer = await get('SELECT * FROM customers WHERE id = ?', [customer_id]);
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }

    const owner = await get('SELECT * FROM owners WHERE id = ?', [owner_id]);
    if (!owner) {
      return res.status(404).json({ success: false, message: 'Owner not found' });
    }

    // Dates
    const [yearStr, monthStr] = billing_month.split('-');
    const yearNum = Number(yearStr);
    const monthNum = Number(monthStr);
    const todayStr = new Date().toISOString().split('T')[0];
    const invDate = invoice_date || todayStr;
    const nextMonthDate = new Date(yearNum, monthNum, 10);
    const invDueDate = due_date || `${nextMonthDate.getFullYear()}-${String(nextMonthDate.getMonth() + 1).padStart(2, '0')}-10`;
    const lastDayOfMonth = new Date(yearNum, monthNum, 0).getDate();
    const pFrom = period_from || `${billing_month}-01`;
    const pTo = period_to || `${billing_month}-${String(lastDayOfMonth).padStart(2, '0')}`;

    // Get next sequential invoice number for this owner (strictly sequence-based, never tied to customer)
    const { nextNum: currentNumber, invoiceNumber: autoInvoiceNumber } = await getNextInvoiceNumberForOwner(owner.invoice_suffix);
    let invoiceNumber = autoInvoiceNumber;
    if (req.body.invoice_number && req.body.invoice_number.trim()) {
      const customNum = req.body.invoice_number.trim();
      const dup = await get('SELECT id FROM invoices WHERE invoice_number = ?', [customNum]);
      if (dup) {
        return res.status(400).json({ success: false, message: `Invoice number "${customNum}" already exists` });
      }
      invoiceNumber = customNum;
    }

    // Fetch master line items to lock descriptions to master
    const masterItems = await all('SELECT * FROM line_items');
    const masterMap = {};
    for (const mi of masterItems) {
      masterMap[mi.id] = mi;
    }

    let totalAmountPaise = 0;
    const processedItems = [];

    const fullMonthName = new Date(yearNum, monthNum - 1, 1).toLocaleString('en-US', { month: 'long' });
    const shortMonthName = new Date(yearNum, monthNum - 1, 1).toLocaleString('en-US', { month: 'short' });

    for (const itm of items) {
      const amountPaise = Math.round(Number(itm.amount_paise ?? (Number(itm.amount || 0) * 100)));
      if (amountPaise <= 0) continue;

      const master = itm.line_item_id ? masterMap[itm.line_item_id] : null;
      // Item name is editable by user; description is locked to master line item
      let itemName = itm.item_name || master?.name || 'Line Item';
      let description = master ? (master.description || '') : (itm.description || '');

      // Ensure line item displays "of <Billing Month> <Year>"
      const hasMonth = itemName.toLowerCase().includes(fullMonthName.toLowerCase()) || itemName.toLowerCase().includes(shortMonthName.toLowerCase());
      if (!hasMonth) {
        itemName = `${itemName} of ${fullMonthName} ${yearNum}`;
      }

      processedItems.push({
        line_item_id: itm.line_item_id || null,
        item_name: itemName,
        description: description,
        allocated_amount_paise: amountPaise,
      });

      totalAmountPaise += amountPaise;
    }

    if (processedItems.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Total invoice amount must be greater than zero',
      });
    }

    // Signature status
    const isTokenConnected = await checkUsbTokenPresent();
    const signatureStatus = (apply_signature && isTokenConnected) ? 'signed' : 'unsigned';
    const signedTimestamp = signatureStatus === 'signed' ? new Date().toISOString() : null;

    const dscSettings = await getDscSettings();
    dscSettings.is_signed = signatureStatus === 'signed';

    const customerSnapshot = {
      id: customer.id,
      company_name: customer.company_name,
      trade_name: customer.trade_name,
      address: customer.address,
      email: customer.email,
      mobile: customer.mobile,
      sequence_number: currentNumber,
    };

    const ownerSnapshot = {
      id: owner.id,
      name: owner.name,
      pan: owner.pan,
      mobile: owner.mobile,
      address: owner.address,
      email: owner.email,
      invoice_suffix: owner.invoice_suffix,
      bank_details: owner.bank_details,
    };

    // Determine initial status: if due_date is in the past, status is overdue
    const initialStatus = (invDueDate < todayStr && totalAmountPaise > 0) ? 'overdue' : 'pending';
    const tdsRateSettingManual = await get("SELECT value FROM settings WHERE key = 'default_tds_rate'");
    const tdsRatePct = parseFloat(tdsRateSettingManual?.value || '31.2');
    const tdsAmountPaise = Math.round(totalAmountPaise * (tdsRatePct / 100));

    // Insert invoice
    const result = await run(
      `INSERT INTO invoices (
        invoice_number,
        billing_month,
        generation_type,
        customer_id,
        owner_id,
        invoice_date,
        due_date,
        period_from,
        period_to,
        total_amount_paise,
        paid_amount_paise,
        outstanding_amount_paise,
        tds_amount_paise,
        tds_outstanding_paise,
        tds_refunded_paise,
        status,
        signature_status,
        signed_at,
        customer_snapshot_json,
        owner_snapshot_json
      ) VALUES (?, ?, 'manual', ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
      [
        invoiceNumber,
        billing_month,
        customer.id,
        owner.id,
        invDate,
        invDueDate,
        pFrom,
        pTo,
        totalAmountPaise,
        totalAmountPaise,
        tdsAmountPaise,
        tdsAmountPaise,
        initialStatus,
        signatureStatus,
        signedTimestamp,
        JSON.stringify(customerSnapshot),
        JSON.stringify(ownerSnapshot),
      ]
    );

    const invoiceId = result.lastID;

    // Note: TDS records are NOT auto-created on invoice creation.
    // They are only created when the user explicitly clicks "Record TDS".

    // Insert items
    for (const itm of processedItems) {
      await run(
        `INSERT INTO invoice_items (
          invoice_id,
          line_item_id,
          item_name,
          description,
          original_customer_amount_paise,
          allocated_amount_paise
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          invoiceId,
          itm.line_item_id,
          itm.item_name,
          itm.description,
          itm.allocated_amount_paise,
          itm.allocated_amount_paise,
        ]
      );
    }

    // Generate PDF
    const genResult = await generateInvoicePDF(
      {
        id: invoiceId,
        invoice_number: invoiceNumber,
        invoice_date: invDate,
        due_date: invDueDate,
        period_from: pFrom,
        period_to: pTo,
        billing_month,
        total_amount_paise: totalAmountPaise,
        customer_snapshot: customerSnapshot,
        owner_snapshot: ownerSnapshot,
        items: processedItems,
        signature_status: signatureStatus,
        signed_at: signedTimestamp,
      },
      dscSettings
    );

    const filePath = typeof genResult === 'object' && genResult.filePath ? String(genResult.filePath) : String(genResult);
    const widgetRect = genResult.widgetRect;

    if (signatureStatus === 'signed') {
      try {
        const rawPdfBuffer = fs.readFileSync(filePath);
        const signedPdfBuffer = await signPdfWithProxKey(rawPdfBuffer, {
          name: dscSettings.dsc_signer_name,
          location: dscSettings.dsc_location,
          reason: dscSettings.dsc_reason,
          widgetRect,
        });
        fs.writeFileSync(filePath, signedPdfBuffer);
      } catch (signErr) {
        console.error('Digital signing error in manual invoice creation:', signErr);
        await run('UPDATE invoices SET signature_status = "unsigned", signed_at = NULL WHERE id = ?', [invoiceId]);
      }
    }

    await run('UPDATE invoices SET pdf_path = ? WHERE id = ?', [filePath, invoiceId]);

    await run(
      `INSERT INTO invoice_pdf_logs (invoice_id, file_path, is_regeneration, status)
       VALUES (?, ?, 0, 'success')`,
      [invoiceId, filePath]
    );

    res.json({
      success: true,
      message: `Invoice ${invoiceNumber} created successfully`,
      data: {
        id: invoiceId,
        invoice_number: invoiceNumber,
        pdf_path: filePath,
        signature_status: signatureStatus,
      },
    });
  } catch (error) {
    console.error('Error creating manual invoice:', error);
    res.status(500).json({ success: false, message: 'Failed to create manual invoice', error: error.message });
  }
};

// GET /api/invoices/:id/pdf - Stream invoice PDF
export const downloadInvoicePDF = async (req, res) => {
  try {
    const { id } = req.params;
    const invoice = await get('SELECT * FROM invoices WHERE id = ?', [id]);
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    let filePath = invoice.pdf_path;

    // If PDF doesn't exist on disk or has corrupt path, regenerate it
    if (!filePath || filePath === '[object Object]' || !fs.existsSync(filePath)) {
      let customerSnapshot = {};
      let ownerSnapshot = {};
      try {
        customerSnapshot = JSON.parse(invoice.customer_snapshot_json);
        ownerSnapshot = JSON.parse(invoice.owner_snapshot_json);
      } catch (e) { }

      const items = await all('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id ASC', [id]);
      const dscSettings = await getDscSettings();

      const genResult = await generateInvoicePDF(
        {
          ...invoice,
          customer_snapshot: customerSnapshot,
          owner_snapshot: ownerSnapshot,
          items,
        },
        dscSettings
      );

      filePath = typeof genResult === 'object' && genResult.filePath ? String(genResult.filePath) : String(genResult);
      await run('UPDATE invoices SET pdf_path = ? WHERE id = ?', [filePath, id]);
    }

    filePath = String(filePath);

    const year = invoice.billing_month ? invoice.billing_month.split('-')[0] : '2026';
    const month = invoice.billing_month ? invoice.billing_month.split('-')[1] : '10';
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthIdx = parseInt(month, 10) - 1;
    const shortMonthStr = (monthIdx >= 0 && monthIdx < 12) ? monthNames[monthIdx] : month;
    const safeNum = String(invoice.invoice_number).replace(/[^a-zA-Z0-9_-]/g, '_');

    let ownerSnap = {};
    try {
      ownerSnap = JSON.parse(invoice.owner_snapshot_json);
    } catch (e) { }
    const ownerWords = (ownerSnap?.name || '').trim().split(/\s+/).filter(Boolean);
    const ownerFirstTwo = (ownerWords.length >= 2 ? `${ownerWords[0]} ${ownerWords[1]}` : (ownerWords[0] || 'Owner')).replace(/[\\/:*?"<>|]/g, '');

    const safeName = `${safeNum}_${ownerFirstTwo}_${shortMonthStr}_${year}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);

    const readStream = fs.createReadStream(filePath);
    readStream.pipe(res);
  } catch (error) {
    console.error('Error downloading invoice PDF:', error);
    res.status(500).json({ success: false, message: 'Failed to download PDF', error: error.message });
  }
};

// POST /api/invoices/batch-sign - Batch sign invoices using PROXKey USB token
export const batchSignInvoices = async (req, res) => {
  try {
    const { billing_month, limit = 25, invoice_ids, pin } = req.body || {};

    // 1. Check if USB Token is plugged in
    const isTokenConnected = await checkUsbTokenPresent();
    if (!isTokenConnected) {
      return res.status(400).json({
        success: false,
        token_connected: false,
        message: 'Watchdata PROXKey USB token is not plugged in. Please insert the USB token into your computer to digitally sign.',
      });
    }

    // 2. Query invoices to sign
    let invoices = [];
    if (Array.isArray(invoice_ids) && invoice_ids.length > 0) {
      const placeholders = invoice_ids.map(() => '?').join(',');
      invoices = await all(`SELECT * FROM invoices WHERE id IN (${placeholders}) ORDER BY id ASC`, invoice_ids);

      const unsignedInvoices = invoices.filter((inv) => inv.signature_status !== 'signed');
      if (unsignedInvoices.length === 0) {
        return res.status(400).json({
          success: false,
          already_signed: true,
          message: 'This invoice is already signed',
        });
      }
      invoices = unsignedInvoices;
    } else {
      let sql = 'SELECT * FROM invoices WHERE 1=1';
      const params = [];
      if (billing_month) {
        sql += ' AND billing_month = ?';
        params.push(billing_month);
      }
      sql += ' ORDER BY id DESC LIMIT ?';
      params.push(Number(limit) || 25);
      invoices = await all(sql, params);
    }

    if (invoices.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No invoices found to sign',
      });
    }

    const dscSettings = await getDscSettings();
    dscSettings.is_signed = true;
    const signedTimestamp = new Date().toISOString();
    let signedCount = 0;

    for (const inv of invoices) {
      const customerSnapshot = JSON.parse(inv.customer_snapshot_json);
      const ownerSnapshot = JSON.parse(inv.owner_snapshot_json);
      const items = await all('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id ASC', [inv.id]);

      // Generate PDF with signature applied
      const genResult = await generateInvoicePDF(
        {
          ...inv,
          customer_snapshot: customerSnapshot,
          owner_snapshot: ownerSnapshot,
          items,
          signature_status: 'signed',
          signed_at: signedTimestamp,
        },
        dscSettings
      );
      const filePath = typeof genResult === 'object' && genResult.filePath ? String(genResult.filePath) : String(genResult);
      const widgetRect = genResult.widgetRect;

      // Apply authentic cryptographic digital signature via WD PROXKey
      if (fs.existsSync(filePath)) {
        try {
          const rawPdfBuffer = fs.readFileSync(filePath);
          const signedPdfBuffer = await signPdfWithProxKey(rawPdfBuffer, {
            name: dscSettings.dsc_signer_name,
            location: dscSettings.dsc_location,
            reason: dscSettings.dsc_reason,
            widgetRect,
            pin,
          });
          fs.writeFileSync(filePath, signedPdfBuffer);
        } catch (signErr) {
          console.warn(`Crypto sign warning for invoice ${inv.invoice_number}:`, signErr.message);
        }
      }

      // Update database
      await run(
        `UPDATE invoices SET 
          signature_status = 'signed', 
          signed_at = ?, 
          pdf_path = ?,
          updated_at = CURRENT_TIMESTAMP 
         WHERE id = ?`,
        [signedTimestamp, filePath, inv.id]
      );

      await run(
        `INSERT INTO invoice_pdf_logs (invoice_id, file_path, is_regeneration, status)
         VALUES (?, ?, 1, 'success')`,
        [inv.id, filePath]
      );

      signedCount++;
    }

    res.json({
      success: true,
      token_connected: true,
      message: `Successfully digitally signed ${signedCount} invoice${signedCount > 1 ? 's' : ''} with PROXKey USB token`,
      signed_count: signedCount,
    });
  } catch (error) {
    console.error('Error batch signing invoices:', error);
    res.status(500).json({ success: false, message: 'Failed to batch sign invoices', error: error.message });
  }
};

// POST /api/invoices/:id/regenerate-pdf - Regenerate invoice PDF (with optional sign)
export const regenerateInvoicePDF = async (req, res) => {
  try {
    const { id } = req.params;
    const { apply_signature } = req.body || {};
    const invoice = await get('SELECT * FROM invoices WHERE id = ?', [id]);
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    let isSigned = invoice.signature_status === 'signed';
    let signedTimestamp = invoice.signed_at;

    if (apply_signature) {
      if (invoice.signature_status === 'signed') {
        return res.status(400).json({
          success: false,
          already_signed: true,
          message: 'This invoice is already signed',
        });
      }
      const isTokenConnected = await checkUsbTokenPresent();
      if (!isTokenConnected) {
        return res.status(400).json({
          success: false,
          token_connected: false,
          message: 'Watchdata PROXKey USB token is not plugged in. Please insert the USB token to digitally sign this invoice.',
        });
      }
      isSigned = true;
      signedTimestamp = new Date().toISOString();
    }

    const customerSnapshot = JSON.parse(invoice.customer_snapshot_json);
    const ownerSnapshot = JSON.parse(invoice.owner_snapshot_json);
    const items = await all('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id ASC', [id]);
    const dscSettings = await getDscSettings();
    dscSettings.is_signed = isSigned;

    const genResult = await generateInvoicePDF(
      {
        ...invoice,
        customer_snapshot: customerSnapshot,
        owner_snapshot: ownerSnapshot,
        items,
        signature_status: isSigned ? 'signed' : 'unsigned',
        signed_at: signedTimestamp,
      },
      dscSettings
    );
    const filePath = typeof genResult === 'object' && genResult.filePath ? String(genResult.filePath) : String(genResult);
    const widgetRect = genResult.widgetRect;

    if (isSigned) {
      // Apply authentic cryptographic digital signature via WD PROXKey
      const rawPdfBuffer = fs.readFileSync(filePath);
      const signedPdfBuffer = await signPdfWithProxKey(rawPdfBuffer, {
        name: dscSettings.dsc_signer_name,
        location: dscSettings.dsc_location,
        reason: dscSettings.dsc_reason,
        widgetRect,
      });
      fs.writeFileSync(filePath, signedPdfBuffer);
    }

    // Only update database AFTER PDF generation and signing succeed
    await run(
      `UPDATE invoices SET 
        pdf_path = ?, 
        signature_status = ?, 
        signed_at = ?,
        updated_at = CURRENT_TIMESTAMP 
       WHERE id = ?`,
      [filePath, isSigned ? 'signed' : 'unsigned', isSigned ? signedTimestamp : null, id]
    );

    await run(
      `INSERT INTO invoice_pdf_logs (invoice_id, file_path, is_regeneration, status)
       VALUES (?, ?, 1, 'success')`,
      [id, filePath]
    );

    res.json({
      success: true,
      message: isSigned ? 'Invoice digitally signed and regenerated successfully' : 'Invoice regenerated successfully',
      data: { pdf_path: filePath, signature_status: isSigned ? 'signed' : 'unsigned' },
    });
  } catch (error) {
    console.error('Error regenerating invoice PDF:', error);
    res.status(500).json({ success: false, message: 'Failed to regenerate PDF', error: error.message });
  }
};

// Helper to thoroughly delete invoice PDF file(s) from disk and clean empty directories
const deleteInvoicePdfFiles = (invoice) => {
  if (!invoice) return;
  try {
    const candidateDirs = [];

    // 1. Direct path from DB
    if (invoice.pdf_path) {
      if (fs.existsSync(invoice.pdf_path)) {
        try {
          fs.unlinkSync(invoice.pdf_path);
        } catch (e) { }
      }
      candidateDirs.push(path.dirname(invoice.pdf_path));
    }

    // 2. Scan invoices storage directory for any matching invoice PDF files
    const storageInvoiceDir = path.resolve(config.storageDir, 'invoices');
    candidateDirs.push(storageInvoiceDir);

    const safeNum = String(invoice.invoice_number).replace(/[^a-zA-Z0-9_-]/g, '_');
    if (fs.existsSync(storageInvoiceDir)) {
      const files = fs.readdirSync(storageInvoiceDir);
      for (const f of files) {
        if (f.startsWith(safeNum) && f.endsWith('.pdf')) {
          try {
            fs.unlinkSync(path.join(storageInvoiceDir, f));
          } catch (e) { }
        }
      }
    }

    // 3. Clean up empty month and year directories
    for (const d of candidateDirs) {
      if (d && fs.existsSync(d)) {
        try {
          const remaining = fs.readdirSync(d);
          if (remaining.length === 0) {
            fs.rmdirSync(d);
            const parent = path.dirname(d);
            if (fs.existsSync(parent) && fs.readdirSync(parent).length === 0) {
              fs.rmdirSync(parent);
            }
          }
        } catch (e) { }
      }
    }
  } catch (err) {
    console.error('Error deleting invoice PDF file:', err);
  }
};

// PUT /api/invoices/:id - Update an invoice (number, dates, billing month)
export const updateInvoice = async (req, res) => {
  try {
    const { id } = req.params;
    const { invoice_number, invoice_date, due_date, billing_month, period_from, period_to } = req.body;

    const invoice = await get('SELECT * FROM invoices WHERE id = ?', [id]);
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    let newInvoiceNumber = invoice.invoice_number;
    if (invoice_number && invoice_number.trim() && invoice_number.trim() !== invoice.invoice_number) {
      const cleanNum = invoice_number.trim();
      const dup = await get('SELECT id FROM invoices WHERE invoice_number = ? AND id != ?', [cleanNum, id]);
      if (dup) {
        return res.status(400).json({ success: false, message: `Invoice number "${cleanNum}" already exists` });
      }
      newInvoiceNumber = cleanNum;
    }

    const newInvoiceDate = invoice_date || invoice.invoice_date;
    const newDueDate = due_date || invoice.due_date;
    const newBillingMonth = billing_month || invoice.billing_month;
    const newPeriodFrom = period_from || invoice.period_from;
    const newPeriodTo = period_to || invoice.period_to;

    await run(
      `UPDATE invoices SET 
        invoice_number = ?, 
        invoice_date = ?, 
        due_date = ?, 
        billing_month = ?,
        period_from = ?,
        period_to = ?,
        updated_at = CURRENT_TIMESTAMP 
       WHERE id = ?`,
      [newInvoiceNumber, newInvoiceDate, newDueDate, newBillingMonth, newPeriodFrom, newPeriodTo, id]
    );

    // If invoice number changed, update and regenerate PDF
    if (newInvoiceNumber !== invoice.invoice_number) {
      try {
        const freshInvoice = await get('SELECT * FROM invoices WHERE id = ?', [id]);
        const customer = await get('SELECT * FROM customers WHERE id = ?', [invoice.customer_id]);
        const owner = await get('SELECT * FROM owners WHERE id = ?', [invoice.owner_id]);
        const items = await all('SELECT * FROM invoice_items WHERE invoice_id = ?', [id]);
        const dscSettings = await getDscSettings();
        dscSettings.is_signed = invoice.signature_status === 'signed';

        if (invoice.pdf_path && fs.existsSync(invoice.pdf_path)) {
          try { fs.unlinkSync(invoice.pdf_path); } catch (_) {}
        }

        const generated = await generateInvoicePDF(freshInvoice, customer, owner, items, dscSettings);
        if (generated?.pdfPath) {
          await run('UPDATE invoices SET pdf_path = ? WHERE id = ?', [generated.pdfPath, id]);
        }
      } catch (pdfErr) {
        console.warn('PDF update warning on invoice edit:', pdfErr.message);
      }
    }

    const updated = await get('SELECT * FROM invoices WHERE id = ?', [id]);
    res.json({ success: true, message: 'Invoice updated successfully', data: updated });
  } catch (err) {
    console.error('Error updating invoice:', err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// DELETE /api/invoices/:id - Delete an unpaid invoice
export const deleteInvoice = async (req, res) => {
  try {
    const { id } = req.params;
    const invoice = await get('SELECT * FROM invoices WHERE id = ?', [id]);
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    if (invoice.paid_amount_paise > 0 || invoice.status === 'paid') {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete invoice: Payments have already been recorded against this invoice.',
      });
    }

    // Delete associated invoice items and pdf logs
    await run('DELETE FROM invoice_items WHERE invoice_id = ?', [id]);
    await run('DELETE FROM invoice_pdf_logs WHERE invoice_id = ?', [id]);
    await run('DELETE FROM invoices WHERE id = ?', [id]);

    // Thoroughly delete generated invoice PDF file from disk
    deleteInvoicePdfFiles(invoice);

    res.json({
      success: true,
      message: `Invoice ${invoice.invoice_number} deleted successfully`,
    });
  } catch (error) {
    console.error('Error deleting invoice:', error);
    res.status(500).json({ success: false, message: 'Failed to delete invoice', error: error.message });
  }
};

// POST /api/invoices/bulk-delete - Bulk delete multiple unpaid invoices
export const bulkDeleteInvoices = async (req, res) => {
  try {
    const { invoice_ids } = req.body || {};
    if (!Array.isArray(invoice_ids) || invoice_ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Please select at least one invoice to delete' });
    }

    const placeholders = invoice_ids.map(() => '?').join(',');
    const invoices = await all(`SELECT * FROM invoices WHERE id IN (${placeholders})`, invoice_ids);

    if (invoices.length === 0) {
      return res.status(404).json({ success: false, message: 'No matching invoices found to delete' });
    }

    let deletedCount = 0;
    let skippedPaidCount = 0;
    const deletedNumbers = [];

    for (const invoice of invoices) {
      // Check if invoice has payments recorded
      if (invoice.paid_amount_paise > 0 || invoice.status === 'paid') {
        skippedPaidCount++;
        continue;
      }

      await run('DELETE FROM invoice_items WHERE invoice_id = ?', [invoice.id]);
      await run('DELETE FROM invoice_pdf_logs WHERE invoice_id = ?', [invoice.id]);
      await run('DELETE FROM invoices WHERE id = ?', [invoice.id]);

      // Thoroughly delete generated invoice PDF file from disk
      deleteInvoicePdfFiles(invoice);

      deletedNumbers.push(invoice.invoice_number);
      deletedCount++;
    }

    let message = `Successfully deleted ${deletedCount} invoice(s).`;
    if (skippedPaidCount > 0) {
      message += ` (${skippedPaidCount} paid invoice(s) were preserved and skipped).`;
    }

    res.json({
      success: true,
      message,
      deleted_count: deletedCount,
      skipped_paid_count: skippedPaidCount,
    });
  } catch (error) {
    console.error('Error bulk deleting invoices:', error);
    res.status(500).json({ success: false, message: 'Failed to delete invoices', error: error.message });
  }
};

// Helper for email template (reads dynamically from settings table)
export const getInvoiceEmailTemplate = async (invoice, customer) => {
  const [yearStr, monthStr] = (invoice.billing_month || '2026-10').split('-');
  const dateObj = new Date(Number(yearStr), Number(monthStr) - 1, 1);
  const fullMonth = dateObj.toLocaleString('en-US', { month: 'long', year: 'numeric' }); // e.g. "November 2026"
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthIdx = parseInt(monthStr, 10) - 1;
  const shortMonthStr = (monthIdx >= 0 && monthIdx < 12) ? monthNames[monthIdx] : monthStr;

  // Read configured subject and body from settings table
  const subjectRow = await get("SELECT value FROM settings WHERE key = 'email_subject_template'");
  const bodyRow = await get("SELECT value FROM settings WHERE key = 'email_body_template'");

  const defaultSubject = "Rental Invoice for {month} from Y's Rialto";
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

  let subject = subjectRow?.value || defaultSubject;
  let body = bodyRow?.value || defaultBody;

  // Dynamically replace variables
  subject = subject
    .replace(/{month}/g, fullMonth)
    .replace(/{invoice_number}/g, invoice.invoice_number || '')
    .replace(/{customer_name}/g, customer?.company_name || '');

  body = body
    .replace(/{month}/g, fullMonth)
    .replace(/{invoice_number}/g, invoice.invoice_number || '')
    .replace(/{customer_name}/g, customer?.company_name || '');

  const safeNum = String(invoice.invoice_number).replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${safeNum}_${shortMonthStr}_${yearStr}.pdf`;

  return { subject, body, fullMonth, shortMonthStr, filename };
};

// GET /api/invoices/:id/email-preview
export const getEmailPreview = async (req, res) => {
  try {
    const { id } = req.params;
    const invoice = await get('SELECT * FROM invoices WHERE id = ?', [id]);
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    const customer = await get('SELECT * FROM customers WHERE id = ?', [invoice.customer_id]);
    const smtpSettings = await getSmtpSettings();
    const template = await getInvoiceEmailTemplate(invoice, customer);

    res.json({
      success: true,
      data: {
        from: smtpSettings.from,
        from_name: smtpSettings.fromName,
        to: customer?.email || '',
        customer_name: customer?.company_name || '',
        subject: template.subject,
        body: template.body,
        attachment_filename: template.filename,
        invoice_number: invoice.invoice_number,
        billing_month: invoice.billing_month,
        total_amount_paise: invoice.total_amount_paise,
      },
    });
  } catch (error) {
    console.error('Error fetching email preview:', error);
    res.status(500).json({ success: false, message: 'Failed to generate email preview', error: error.message });
  }
};

// POST /api/invoices/:id/send-email
export const sendInvoiceEmail = async (req, res) => {
  try {
    const { id } = req.params;
    const { to, subject, body, cc } = req.body || {};

    const invoice = await get('SELECT * FROM invoices WHERE id = ?', [id]);
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    const customer = await get('SELECT * FROM customers WHERE id = ?', [invoice.customer_id]);
    const recipientEmail = to || customer?.email;
    if (!recipientEmail) {
      return res.status(400).json({
        success: false,
        message: 'No recipient email specified and customer has no email address configured.',
      });
    }

    const template = await getInvoiceEmailTemplate(invoice, customer);
    const emailSubject = subject || template.subject;
    const emailBody = body || template.body;

    // Ensure PDF file exists on disk
    let filePath = invoice.pdf_path;
    if (!filePath || filePath === '[object Object]' || !fs.existsSync(filePath)) {
      let customerSnapshot = {};
      let ownerSnapshot = {};
      try {
        customerSnapshot = JSON.parse(invoice.customer_snapshot_json);
        ownerSnapshot = JSON.parse(invoice.owner_snapshot_json);
      } catch (e) { }

      const items = await all('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id ASC', [id]);
      const dscSettings = await getDscSettings();

      const genResult = await generateInvoicePDF(
        {
          ...invoice,
          customer_snapshot: customerSnapshot,
          owner_snapshot: ownerSnapshot,
          items,
        },
        dscSettings
      );
      filePath = typeof genResult === 'object' && genResult.filePath ? String(genResult.filePath) : String(genResult);
      await run('UPDATE invoices SET pdf_path = ? WHERE id = ?', [filePath, id]);
    }

    filePath = String(filePath);

    const attachments = [
      {
        filename: template.filename,
        path: filePath,
        contentType: 'application/pdf',
      },
    ];

    const sendResult = await sendEmail({
      to: recipientEmail,
      cc: cc || undefined,
      subject: emailSubject,
      text: emailBody,
      attachments,
    });

    if (!sendResult.success) {
      return res.status(400).json({
        success: false,
        message: sendResult.error || 'Failed to send invoice email.',
        rawError: sendResult.rawError,
      });
    }

    const emailedTimestamp = new Date().toISOString();
    await run(
      `UPDATE invoices 
       SET email_status = 'sent', emailed_at = ?, last_emailed_to = ?, updated_at = CURRENT_TIMESTAMP 
       WHERE id = ?`,
      [emailedTimestamp, recipientEmail, id]
    );

    res.json({
      success: true,
      message: `Invoice ${invoice.invoice_number} sent successfully to ${recipientEmail}`,
      messageId: sendResult.messageId,
    });
  } catch (error) {
    console.error('Error sending invoice email:', error);
    res.status(500).json({ success: false, message: 'Failed to send invoice email', error: error.message });
  }
};

// GET /api/invoices/bulk-email-preview - Preview bulk email with multiple invoice attachments
export const getBulkEmailPreview = async (req, res) => {
  try {
    const { invoice_ids } = req.query;
    if (!invoice_ids) {
      return res.status(400).json({ success: false, message: 'invoice_ids parameter is required' });
    }
    const ids = String(invoice_ids).split(',').map((id) => Number(id.trim())).filter(Boolean);
    if (ids.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid invoice IDs provided' });
    }

    const placeholders = ids.map(() => '?').join(',');
    const invoices = await all(
      `SELECT i.*, c.company_name, c.email AS customer_email, o.name AS owner_name, o.invoice_suffix
       FROM invoices i
       JOIN customers c ON i.customer_id = c.id
       JOIN owners o ON i.owner_id = o.id
       WHERE i.id IN (${placeholders})`,
      ids
    );

    if (invoices.length === 0) {
      return res.status(404).json({ success: false, message: 'No invoices found' });
    }

    const primary = invoices[0];
    const customer = await get('SELECT * FROM customers WHERE id = ?', [primary.customer_id]);
    const smtpSettings = await getSmtpSettings();

    const [yearStr, monthStr] = (primary.billing_month || '2026-11').split('-');
    const dateObj = new Date(Number(yearStr), Number(monthStr) - 1, 1);
    const fullMonth = dateObj.toLocaleString('en-US', { month: 'long', year: 'numeric' });

    // Read configured subject and body from settings table
    const subjectRow = await get("SELECT value FROM settings WHERE key = 'email_subject_template'");
    const bodyRow = await get("SELECT value FROM settings WHERE key = 'email_body_template'");

    const defaultSubject = subjectRow && subjectRow.value
      ? subjectRow.value
        .replace(/{month}/g, fullMonth)
        .replace(/{invoice_number}/g, invoices.map((inv) => inv.invoice_number).join(', '))
      : `Rental Invoices for ${fullMonth} from Y's Rialto`;

    const rawBody = (bodyRow && bodyRow.value) ? bodyRow.value : `Dear Sir/Madam, 

Greetings of the day.

Please find attached the Invoice Copies for your reference.

Kindly request you to arrange the payment on or before the due date mentioned in the invoice.

This is a digitally signed document and does not require any signature.

In case of any query on this invoice, Please contact rental@ysrialto.com duly mentioning the invoice number. 

Kind Reminder: As I am a Non-Resident Indian (NRI), I am required by the Indian Income Tax Act to receive rent payments after the deduction of Tax Deducted at Source (TDS). The current TDS rate for rent paid to an NRI is 31.2%.

Please arrange to pay the monthly rent after deducting this TDS amount. You are responsible for depositing the deducted amount with the Indian government and providing me with the TDS certificate on a quarterly basis.

Thanking you with best regards

Mohammed Yaser Panakkat
Mobile No: +91 9633404080
Whats App No (UAE Contact No) : +97150 4000674`;

    const defaultBody = rawBody
      .replace(/{month}/g, fullMonth)
      .replace(/{customer_name}/g, customer?.company_name || primary.company_name)
      .replace(/{invoice_number}/g, invoices.map((inv) => inv.invoice_number).join(', '));

    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthIdx = parseInt(monthStr, 10) - 1;
    const shortMonthStr = (monthIdx >= 0 && monthIdx < 12) ? monthNames[monthIdx] : monthStr;

    const attachments = invoices.map((inv) => {
      const safeNum = String(inv.invoice_number).replace(/[^a-zA-Z0-9_-]/g, '_');
      const ownerWords = (inv.owner_name || '').trim().split(/\s+/).filter(Boolean);
      const ownerFirstTwo = (ownerWords.length >= 2 ? `${ownerWords[0]} ${ownerWords[1]}` : (ownerWords[0] || 'Owner')).replace(/[\\/:*?"<>|]/g, '');
      return {
        invoice_id: inv.id,
        invoice_number: inv.invoice_number,
        owner_name: inv.owner_name,
        filename: `${safeNum}_${ownerFirstTwo}_${shortMonthStr}_${yearStr}.pdf`,
      };
    });

    res.json({
      success: true,
      data: {
        from: smtpSettings.from,
        from_name: smtpSettings.fromName,
        to: customer?.email || primary.customer_email || '',
        customer_id: primary.customer_id,
        customer_name: customer?.company_name || primary.company_name,
        subject: defaultSubject,
        body: defaultBody,
        billing_month: primary.billing_month,
        invoices: invoices.map((inv) => ({
          id: inv.id,
          invoice_number: inv.invoice_number,
          owner_name: inv.owner_name,
          email_status: inv.email_status,
        })),
        attachments,
      },
    });
  } catch (error) {
    console.error('Error fetching bulk email preview:', error);
    res.status(500).json({ success: false, message: 'Failed to generate bulk email preview', error: error.message });
  }
};

// POST /api/invoices/bulk-send-email - Send multiple invoice PDFs in ONE email
export const bulkSendInvoiceEmail = async (req, res) => {
  try {
    const { invoice_ids, to, subject, body, cc } = req.body || {};
    if (!Array.isArray(invoice_ids) || invoice_ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Please select at least one invoice to email' });
    }

    const placeholders = invoice_ids.map(() => '?').join(',');
    const invoices = await all(
      `SELECT i.*, c.company_name, c.email AS customer_email, o.name AS owner_name, o.invoice_suffix
       FROM invoices i
       JOIN customers c ON i.customer_id = c.id
       JOIN owners o ON i.owner_id = o.id
       WHERE i.id IN (${placeholders})`,
      invoice_ids
    );

    if (invoices.length === 0) {
      return res.status(404).json({ success: false, message: 'No matching invoices found' });
    }

    const recipientEmail = to || invoices[0].customer_email;
    if (!recipientEmail) {
      return res.status(400).json({ success: false, message: 'No recipient email address specified and customer has no email configured' });
    }

    const dscSettings = await getDscSettings();
    const attachments = [];

    for (const inv of invoices) {
      let filePath = inv.pdf_path;
      if (!filePath || filePath === '[object Object]' || !fs.existsSync(filePath)) {
        let customerSnapshot = {};
        let ownerSnapshot = {};
        try {
          customerSnapshot = JSON.parse(inv.customer_snapshot_json);
          ownerSnapshot = JSON.parse(inv.owner_snapshot_json);
        } catch (e) { }

        const items = await all('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id ASC', [inv.id]);
        const genResult = await generateInvoicePDF(
          {
            ...inv,
            customer_snapshot: customerSnapshot,
            owner_snapshot: ownerSnapshot,
            items,
          },
          dscSettings
        );
        filePath = typeof genResult === 'object' && genResult.filePath ? String(genResult.filePath) : String(genResult);
        await run('UPDATE invoices SET pdf_path = ? WHERE id = ?', [filePath, inv.id]);
      }

      filePath = String(filePath);
      const [year, month] = (inv.billing_month || '2026-11').split('-');
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const mIdx = parseInt(month, 10) - 1;
      const shortM = (mIdx >= 0 && mIdx < 12) ? monthNames[mIdx] : month;
      const safeNum = String(inv.invoice_number).replace(/[^a-zA-Z0-9_-]/g, '_');
      const ownerWords = (inv.owner_name || '').trim().split(/\s+/).filter(Boolean);
      const ownerFirstTwo = (ownerWords.length >= 2 ? `${ownerWords[0]} ${ownerWords[1]}` : (ownerWords[0] || 'Owner')).replace(/[\\/:*?"<>|]/g, '');
      const filename = `${safeNum}_${ownerFirstTwo}_${shortM}_${year}.pdf`;

      attachments.push({
        filename,
        path: filePath,
        contentType: 'application/pdf',
      });
    }

    const [yearStr, monthStr] = (invoices[0].billing_month || '2026-11').split('-');
    const dateObj = new Date(Number(yearStr), Number(monthStr) - 1, 1);
    const fullMonth = dateObj.toLocaleString('en-US', { month: 'long', year: 'numeric' });

    const emailSubject = subject || `Rental Invoices for ${fullMonth} from Y's Rialto`;
    const emailBody = body || DEFAULT_EMAIL_BODY;

    const sendResult = await sendEmail({
      to: recipientEmail,
      cc: cc || undefined,
      subject: emailSubject,
      text: emailBody,
      attachments,
    });

    if (!sendResult.success) {
      return res.status(400).json({
        success: false,
        message: sendResult.error || 'Failed to send bulk email.',
        rawError: sendResult.rawError,
      });
    }

    const emailedTimestamp = new Date().toISOString();
    await run(
      `UPDATE invoices 
       SET email_status = 'sent', emailed_at = ?, last_emailed_to = ?, updated_at = CURRENT_TIMESTAMP 
       WHERE id IN (${placeholders})`,
      [emailedTimestamp, recipientEmail, ...invoice_ids]
    );

    res.json({
      success: true,
      message: `Successfully emailed ${invoices.length} invoices to ${recipientEmail} with ${attachments.length} PDF attachments`,
      data: {
        sent_count: invoices.length,
        recipient: recipientEmail,
        invoice_numbers: invoices.map((i) => i.invoice_number),
        messageId: sendResult.messageId,
      },
    });
  } catch (error) {
    console.error('Error in bulkSendInvoiceEmail:', error);
    res.status(500).json({ success: false, message: 'Failed to send bulk email', error: error.message });
  }
};
