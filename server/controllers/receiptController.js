import { all, get, run } from '../database/db.js';
import { generateReceiptPDF } from '../utils/receiptPdfGenerator.js';
import { sendEmail, getSmtpSettings } from '../utils/emailService.js';
import { config } from '../config/index.js';
import fs from 'fs';
import path from 'path';

/**
 * Get starting receipt number from settings
 */
export const getStartingReceiptNumber = async () => {
  const row = await get("SELECT value FROM settings WHERE key = 'starting_receipt_number'");
  return row ? parseInt(row.value, 10) : 101;
};

/**
 * Generate next sequential credit receipt number for an owner
 * Format: CR-001H, CR-002H, etc.
 */
export const generateNextCreditReceiptNumber = async (ownerId) => {
  const owner = await get('SELECT id, invoice_suffix FROM owners WHERE id = ?', [ownerId]);
  if (!owner) throw new Error('Owner not found');

  const suffix = owner.invoice_suffix || '';

  const lastCredit = await get(
    `SELECT receipt_number FROM payments_receipts 
     WHERE owner_id = ? AND (receipt_number LIKE 'CR-%' OR payment_mode = 'Credit')
     ORDER BY id DESC LIMIT 1`,
    [ownerId]
  );

  if (!lastCredit || !lastCredit.receipt_number) {
    return `CR-001${suffix}`;
  }

  const match = lastCredit.receipt_number.match(/CR-(\d+)/i);
  if (match) {
    const nextNum = parseInt(match[1], 10) + 1;
    return `CR-${String(nextNum).padStart(3, '0')}${suffix}`;
  }

  return `CR-001${suffix}`;
};

/**
 * Generate next sequential bank receipt number for an owner
 * Format: {number}{owner_suffix}, e.g., 301H, 302H, 301S (excluding credit receipts)
 */
export const generateNextBankReceiptNumber = async (ownerId) => {
  const owner = await get('SELECT id, invoice_suffix FROM owners WHERE id = ?', [ownerId]);
  if (!owner) throw new Error('Owner not found');

  const suffix = owner.invoice_suffix || '';
  const startNum = await getStartingReceiptNumber();

  const lastReceipt = await get(
    `SELECT receipt_number FROM payments_receipts 
     WHERE owner_id = ? AND receipt_number NOT LIKE 'CR-%' AND payment_mode != 'Credit' AND amount_received_paise > 0
     ORDER BY id DESC LIMIT 1`,
    [ownerId]
  );

  if (!lastReceipt || !lastReceipt.receipt_number) {
    return `${startNum}${suffix}`;
  }

  const match = lastReceipt.receipt_number.match(/^(\d+)/);
  if (match) {
    const nextNum = parseInt(match[1], 10) + 1;
    return `${Math.max(nextNum, startNum)}${suffix}`;
  }

  return `${startNum}${suffix}`;
};

/**
 * Generate sequential receipt number for an owner
 * Delegates to bank or credit generator
 */
export const generateNextReceiptNumber = async (ownerId, isCredit = false) => {
  if (isCredit) {
    return generateNextCreditReceiptNumber(ownerId);
  }
  return generateNextBankReceiptNumber(ownerId);
};

/**
 * Generate next sequential TDS number
 * Format: 001, 002, etc. (no TDS prefix)
 */
export const generateNextTdsNumber = async () => {
  const startRow = await get("SELECT value FROM settings WHERE key = 'starting_tds_number'");
  const startNum = startRow ? parseInt(startRow.value, 10) : 1;

  const lastTds = await get(
    'SELECT tds_number FROM tds_records ORDER BY id DESC LIMIT 1'
  );

  if (!lastTds || !lastTds.tds_number) {
    return String(startNum).padStart(3, '0');
  }

  const match = lastTds.tds_number.match(/(\d+)/);
  if (match) {
    const nextNum = parseInt(match[1], 10) + 1;
    return String(Math.max(nextNum, startNum)).padStart(3, '0');
  }

  return String(startNum).padStart(3, '0');
};

/**
 * Format dynamic receipt description based on invoice line items
 */
export const formatReceiptDescription = (itemNamesConcat, billingMonth) => {
  let monthText = '';
  if (billingMonth && /^\d{4}-\d{2}$/.test(billingMonth)) {
    const [y, m] = billingMonth.split('-');
    const d = new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1);
    const monthName = d.toLocaleString('en-US', { month: 'long' });
    monthText = ` for the Month of ${monthName} ${y}`;
  }

  if (!itemNamesConcat) {
    return monthText ? `Rent${monthText}` : 'Rental Payment Settlement';
  }

  const str = String(itemNamesConcat).toLowerCase();
  const hasRent = str.includes('rent');
  const hasCam = str.includes('maintenance') || str.includes('cam') || str.includes('common area');

  if (hasRent && hasCam) {
    return `Rent & CAM Charges${monthText}`;
  } else if (hasRent) {
    return `Rent${monthText}`;
  } else if (hasCam) {
    return `Common Area Maintenance${monthText}`;
  } else {
    const firstItem = itemNamesConcat.split(';;')[0].replace(/ of \w+ \d{4}/i, '').replace(/ for the Month of \w+ \d{4}/i, '').trim();
    return `${firstItem || 'Rent'}${monthText}`;
  }
};

/**
 * Synchronize invoice payment state, remaining net due, excess credits, and statuses
 * across ALL receipts linked to this invoice. Supports multiple receipts per invoice.
 */
export const syncInvoicePaymentState = async (invoiceId) => {
  if (!invoiceId) return;

  const invoice = await get('SELECT * FROM invoices WHERE id = ?', [invoiceId]);
  if (!invoice) return;

  const tdsRateSetting = await get("SELECT value FROM settings WHERE key = 'default_tds_rate'");
  const tdsRateFraction = parseFloat(tdsRateSetting?.value || '31.2') / 100;
  const invoiceTds = invoice.tds_amount_paise || Math.round((invoice.total_amount_paise || 0) * tdsRateFraction);
  const netDueTotal = Math.max(0, (invoice.total_amount_paise || 0) - invoiceTds);

  // Get all receipts linked to this invoice chronologically
  const linkedReceipts = await all(
    'SELECT * FROM payments_receipts WHERE invoice_id = ? ORDER BY payment_date ASC, id ASC',
    [invoiceId]
  );

  let accumulatedCash = 0;

  for (const r of linkedReceipts) {
    const effectiveReceiptAmount = (r.amount_received_paise || 0) + (r.credit_applied_paise || 0);
    const remainingNetDue = Math.max(0, netDueTotal - accumulatedCash);
    const appliedToInvoice = Math.min(effectiveReceiptAmount, remainingNetDue);
    // Excess can only come from fresh cash received, never from applied credit
    const excess = Math.max(0, Math.min(r.amount_received_paise || 0, effectiveReceiptAmount - remainingNetDue));

    // Update receipt excess if changed
    if (r.excess_amount_paise !== excess) {
      await run('UPDATE payments_receipts SET excess_amount_paise = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
        excess,
        r.id,
      ]);
    }

    // Sync bank_credits for this receipt (excess cash deposited with 0% TDS)
    if (excess > 0) {
      const existingCredit = await get('SELECT * FROM bank_credits WHERE receipt_id = ? AND source_type = "excess_payment"', [r.id]);
      if (existingCredit) {
        const used = existingCredit.used_amount_paise || 0;
        const newBal = Math.max(0, excess - used);
        await run(
          'UPDATE bank_credits SET credit_amount_paise = ?, balance_amount_paise = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
          [excess, newBal, existingCredit.id]
        );
      } else {
        await run(
          `INSERT INTO bank_credits (
            customer_id, owner_id, receipt_id, credit_amount_paise, used_amount_paise, balance_amount_paise, source_type, notes
          ) VALUES (?, ?, ?, ?, 0, ?, 'excess_payment', ?)`,
          [
            r.customer_id,
            r.owner_id,
            r.id,
            excess,
            excess,
            `Excess bank payment on Receipt #${r.receipt_number} against Invoice #${invoice.invoice_number} (0% TDS)`,
          ]
        );
      }
    } else {
      await run('DELETE FROM bank_credits WHERE receipt_id = ? AND source_type = "excess_payment"', [r.id]);
    }

    accumulatedCash += appliedToInvoice;
  }

  // Get total TDS recorded against this invoice from tds_records
  const tdsRecordedRow = await get(
    'SELECT COALESCE(SUM(applied_amount_paise), 0) as total_tds FROM tds_records WHERE invoice_id = ?',
    [invoiceId]
  );
  const totalTdsRecorded = tdsRecordedRow?.total_tds || 0;
  const newTdsOutstanding = Math.max(0, invoiceTds - totalTdsRecorded);
  const newRentOutstanding = Math.max(0, netDueTotal - accumulatedCash);

  const isRentPaid = accumulatedCash >= netDueTotal && netDueTotal > 0;
  const isTdsPaid = totalTdsRecorded >= invoiceTds && invoiceTds > 0;

  let newStatus = 'pending';
  if (isRentPaid || newRentOutstanding === 0) {
    newStatus = 'paid';
  } else if (accumulatedCash > 0 || totalTdsRecorded > 0 || (invoice.tds_refunded_paise || 0) > 0) {
    newStatus = 'partial';
  } else if (invoice.due_date && invoice.due_date < new Date().toISOString().split('T')[0]) {
    newStatus = 'overdue';
  }

  await run(
    `UPDATE invoices SET 
      paid_amount_paise = ?,
      outstanding_amount_paise = ?,
      status = ?,
      tds_amount_paise = ?,
      tds_outstanding_paise = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?`,
    [
      accumulatedCash,
      newRentOutstanding,
      newStatus,
      invoiceTds,
      newTdsOutstanding,
      invoiceId,
    ]
  );

  // If a TDS record has been explicitly recorded for this invoice, keep receipt_id in sync
  const latestReceipt = linkedReceipts[linkedReceipts.length - 1];
  const existingTds = await get('SELECT * FROM tds_records WHERE invoice_id = ?', [invoiceId]);
  if (existingTds) {
    await run(
      'UPDATE tds_records SET receipt_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [latestReceipt ? latestReceipt.id : null, existingTds.id]
    );
  }
};

/**
 * GET /api/receipts - List receipts with filters and stats (Latest first)
 */
export const getAll = async (req, res) => {
  try {
    const { customer_id, owner_id, invoice_id, date_from, date_to, search, page, limit } = req.query;

    let query = `
      SELECT 
        pr.*,
        c.company_name as customer_name,
        c.email as customer_email,
        c.address as customer_address,
        o.name as owner_name,
        o.invoice_suffix as owner_suffix,
        o.pan as owner_pan,
        o.bank_details as owner_bank_details,
        i.invoice_number,
        i.billing_month,
        i.total_amount_paise as invoice_total_paise,
        i.outstanding_amount_paise as invoice_outstanding_paise,
        i.paid_amount_paise as invoice_paid_paise,
        t.id as tds_record_id,
        t.tds_number,
        t.certificate_number,
        t.status as tds_status,
        t.outstanding_amount_paise as tds_outstanding_paise
      FROM payments_receipts pr
      JOIN customers c ON pr.customer_id = c.id
      JOIN owners o ON pr.owner_id = o.id
      LEFT JOIN invoices i ON pr.invoice_id = i.id
      LEFT JOIN tds_records t ON t.receipt_id = pr.id
      WHERE 1=1
    `;
    const params = [];

    if (customer_id) {
      query += ` AND pr.customer_id = ?`;
      params.push(customer_id);
    }
    if (owner_id) {
      query += ` AND pr.owner_id = ?`;
      params.push(owner_id);
    }
    if (invoice_id) {
      query += ` AND pr.invoice_id = ?`;
      params.push(invoice_id);
    }
    if (date_from) {
      query += ` AND pr.payment_date >= ?`;
      params.push(date_from);
    }
    if (date_to) {
      query += ` AND pr.payment_date <= ?`;
      params.push(date_to);
    }
    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      query += ` AND (pr.receipt_number LIKE ? OR pr.reference_number LIKE ? OR c.company_name LIKE ? OR o.name LIKE ? OR i.invoice_number LIKE ?)`;
      params.push(term, term, term, term, term);
    }

    // Strict Latest First
    query += ` ORDER BY pr.id DESC`;

    const receipts = await all(query, params);

    // Calculate aggregated stats across the dataset or selection
    const statsQuery = `
      SELECT 
        COUNT(id) as total_receipts,
        COALESCE(SUM(total_settlement_paise), 0) as total_settlement_paise,
        COALESCE(SUM(amount_received_paise), 0) as total_received_paise,
        COALESCE(SUM(credit_applied_paise), 0) as total_credits_applied_paise,
        COALESCE(SUM(tds_amount_paise), 0) as total_tds_paise
      FROM payments_receipts
    `;
    const stats = await get(statsQuery);
    const activeCreditsRow = await get('SELECT COALESCE(SUM(balance_amount_paise), 0) as active_credits_paise FROM bank_credits WHERE balance_amount_paise > 0');

    // Calculate pagination
    const total = receipts.length;
    const isAll = String(limit).toLowerCase() === 'all' || (!page && !limit);
    const limitNum = isAll ? total : Math.max(1, parseInt(limit, 10) || 25);
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const totalPages = isAll || total === 0 ? 1 : Math.ceil(total / limitNum);

    const startIndex = (pageNum - 1) * limitNum;
    const pagedReceipts = isAll ? receipts : receipts.slice(startIndex, startIndex + limitNum);

    res.json({
      success: true,
      data: pagedReceipts,
      pagination: {
        total,
        page: isAll ? 1 : pageNum,
        limit: limitNum,
        totalPages,
      },
      stats: {
        totalReceipts: stats?.total_receipts || 0,
        totalSettlementPaise: stats?.total_settlement_paise || 0,
        totalReceivedPaise: stats?.total_received_paise || 0,
        totalCreditsAppliedPaise: stats?.total_credits_applied_paise || 0,
        activeCreditsPaise: activeCreditsRow?.active_credits_paise || 0,
        totalTdsPaise: stats?.total_tds_paise || 0,
      },
    });
  } catch (error) {
    console.error('Error fetching receipts:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * GET /api/receipts/:id - Get single receipt details
 */
export const getById = async (req, res) => {
  try {
    const { id } = req.params;
    const receipt = await get(
      `SELECT 
        pr.*,
        c.company_name as customer_name,
        c.email as customer_email,
        c.address as customer_address,
        o.name as owner_name,
        o.invoice_suffix as owner_suffix,
        o.address as owner_address,
        o.pan as owner_pan,
        o.bank_details as owner_bank_details,
        i.invoice_number,
        i.invoice_date,
        i.total_amount_paise as invoice_total_paise,
        t.id as tds_record_id,
        t.tds_number,
        t.certificate_number,
        t.status as tds_status,
        t.outstanding_amount_paise as tds_outstanding_paise
      FROM payments_receipts pr
      JOIN customers c ON pr.customer_id = c.id
      JOIN owners o ON pr.owner_id = o.id
      LEFT JOIN invoices i ON pr.invoice_id = i.id
      LEFT JOIN tds_records t ON t.receipt_id = pr.id
      WHERE pr.id = ?`,
      [id]
    );

    if (!receipt) {
      return res.status(404).json({ success: false, message: 'Receipt not found' });
    }

    res.json({ success: true, data: receipt });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * POST /api/receipts - Record a new payment receipt
 */
export const create = async (req, res) => {
  try {
    const {
      customer_id,
      owner_id: reqOwnerId,
      invoice_id,
      payment_date,
      payment_mode = 'Bank Transfer',
      reference_number,
      description,
      total_settlement_paise,
      amount_received_paise = 0,
      credit_applied_paise = 0,
      tds_rate_pct = 31.2,
      tds_amount_paise = 0,
    } = req.body;

    if (!customer_id) {
      return res.status(400).json({ success: false, message: 'Customer/Tenant is required' });
    }

    let freshBankReceived = parseInt(amount_received_paise || 0, 10);
    let appliedCredit = parseInt(credit_applied_paise || 0, 10);
    let totalSettlement = total_settlement_paise ? parseInt(total_settlement_paise, 10) : (freshBankReceived + appliedCredit);

    if (totalSettlement <= 0 && freshBankReceived <= 0 && appliedCredit <= 0) {
      return res.status(400).json({ success: false, message: 'Valid settlement amount or Credit is required' });
    }

    if (totalSettlement > 0 && freshBankReceived === 0 && appliedCredit === 0) {
      freshBankReceived = totalSettlement;
    }

    let resolvedOwnerId = reqOwnerId;
    let linkedInvoice = null;

    // Fetch TDS rate from settings
    const tdsRateSetting = await get("SELECT value FROM settings WHERE key = 'default_tds_rate'");
    const tdsRateFraction = parseFloat(tdsRateSetting?.value || '31.2') / 100;

    if (invoice_id) {
      linkedInvoice = await get(
        `SELECT i.*, 
          (SELECT GROUP_CONCAT(item_name, ';;') FROM invoice_items WHERE invoice_id = i.id) as item_names_concat 
         FROM invoices i WHERE i.id = ?`,
        [invoice_id]
      );
      if (!linkedInvoice) {
        return res.status(404).json({ success: false, message: 'Linked invoice not found' });
      }

      if (linkedInvoice.customer_id !== parseInt(customer_id, 10)) {
        return res.status(400).json({ success: false, message: 'Selected invoice belongs to a different tenant.' });
      }

      const invoiceTds = linkedInvoice.tds_amount_paise || Math.round((linkedInvoice.total_amount_paise || 0) * tdsRateFraction);
      const netDueForInvoice = Math.max(0, linkedInvoice.total_amount_paise - invoiceTds - (linkedInvoice.paid_amount_paise || 0));

      // Prevent payments on already fully settled invoices
      if (linkedInvoice.status === 'paid' && netDueForInvoice <= 0) {
        return res.status(400).json({
          success: false,
          message: `Invoice ${linkedInvoice.invoice_number} is already fully paid.`,
        });
      }

      resolvedOwnerId = linkedInvoice.owner_id;
    }

    if (!resolvedOwnerId) {
      return res.status(400).json({ success: false, message: 'Owner is required' });
    }

    let priorCreditPaise = 0;
    let creditBalanceAfterPaise = 0;

    // Deduct from bank_credits if credit is being applied
    if (appliedCredit > 0) {
      const activeCredits = await all(
        'SELECT * FROM bank_credits WHERE customer_id = ? AND owner_id = ? AND balance_amount_paise > 0 ORDER BY id ASC',
        [customer_id, resolvedOwnerId]
      );
      priorCreditPaise = activeCredits.reduce((sum, cr) => sum + (cr.balance_amount_paise || 0), 0);
      creditBalanceAfterPaise = Math.max(0, priorCreditPaise - appliedCredit);

      let remCredit = appliedCredit;
      for (const cr of activeCredits) {
        if (remCredit <= 0) break;
        const deduct = Math.min(cr.balance_amount_paise, remCredit);
        await run(
          'UPDATE bank_credits SET used_amount_paise = used_amount_paise + ?, balance_amount_paise = balance_amount_paise - ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
          [deduct, deduct, cr.id]
        );
        remCredit -= deduct;
      }
    }

    // Resolve description dynamically according to actual invoice line items (Rent, CAM, or both)
    let finalDescription = description;
    if (linkedInvoice) {
      const dynamicDesc = formatReceiptDescription(linkedInvoice.item_names_concat, linkedInvoice.billing_month);
      const isCAMInInvoice =
        linkedInvoice.item_names_concat?.toLowerCase().includes('maintenance') ||
        linkedInvoice.item_names_concat?.toLowerCase().includes('cam');
      if (!finalDescription || (!isCAMInInvoice && finalDescription.includes('Rent & CAM'))) {
        finalDescription = dynamicDesc;
      }
    }

    const isPureCredit = appliedCredit > 0 && freshBankReceived === 0;

    // Resolve payment mode
    let finalPaymentMode = payment_mode;
    if (isPureCredit) {
      finalPaymentMode = 'Credit';
    } else if (appliedCredit > 0 && freshBankReceived > 0) {
      const cleanBase = (payment_mode || 'Bank Transfer').replace(/\s*\+\s*Credit/gi, '').trim();
      finalPaymentMode = `${cleanBase || 'Bank Transfer'} + Credit`;
    }

    // 1. Generate sequential receipt number (CR-001H for credit, 301H for bank) or use custom number
    let receiptNumber = await generateNextReceiptNumber(resolvedOwnerId, isPureCredit);
    if (req.body.receipt_number && req.body.receipt_number.trim()) {
      const customRec = req.body.receipt_number.trim();
      const dup = await get('SELECT id FROM payments_receipts WHERE receipt_number = ?', [customRec]);
      if (dup) {
        return res.status(400).json({ success: false, message: `Receipt number "${customRec}" already exists` });
      }
      receiptNumber = customRec;
    }

    const effectiveTotal = freshBankReceived + appliedCredit;

    const receiptResult = await run(
      `INSERT INTO payments_receipts (
        receipt_number,
        customer_id,
        owner_id,
        invoice_id,
        payment_date,
        payment_mode,
        reference_number,
        description,
        total_settlement_paise,
        amount_received_paise,
        credit_applied_paise,
        tds_rate_pct,
        tds_amount_paise,
        excess_amount_paise,
        prior_credit_paise,
        credit_balance_after_paise,
        email_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?, 'unsent')`,
      [
        receiptNumber,
        customer_id,
        resolvedOwnerId,
        invoice_id || null,
        payment_date || new Date().toISOString().split('T')[0],
        finalPaymentMode,
        reference_number || null,
        finalDescription || null,
        effectiveTotal,
        freshBankReceived,
        appliedCredit,
        priorCreditPaise,
        creditBalanceAfterPaise,
      ]
    );

    const receiptId = receiptResult.lastID;

    // 2. Synchronize invoice and TDS records if linked
    let tdsRecord = null;
    if (invoice_id) {
      // If a TDS record was already recorded by the user, link this receipt to it
      const existingTds = await get('SELECT * FROM tds_records WHERE invoice_id = ?', [invoice_id]);
      if (existingTds) {
        tdsRecord = existingTds;
        if (!existingTds.receipt_id) {
          await run('UPDATE tds_records SET receipt_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [receiptId, existingTds.id]);
        }
      }

      // Synchronize all receipts, excess credits, and invoice status
      await syncInvoicePaymentState(invoice_id);
    }

    // 3. Generate Receipt PDF (Only for fresh bank receipts, disabled for pure credit settlements)
    const customer = await get('SELECT * FROM customers WHERE id = ?', [customer_id]);
    const owner = await get('SELECT * FROM owners WHERE id = ?', [resolvedOwnerId]);

    // Fetch refreshed receipt record for exact excess / applied values
    const freshReceipt = await get('SELECT * FROM payments_receipts WHERE id = ?', [receiptId]);

    let pdfResult = null;
    if (!isPureCredit) {
      try {
        pdfResult = await generateReceiptPDF({
          id: receiptId,
          receipt_number: receiptNumber,
          payment_date: payment_date || new Date().toISOString().split('T')[0],
          payment_mode: finalPaymentMode,
          reference_number: reference_number || '',
          description: finalDescription,
          total_settlement_paise: effectiveTotal,
          amount_received_paise: freshBankReceived,
          credit_applied_paise: appliedCredit,
          excess_amount_paise: freshReceipt?.excess_amount_paise || 0,
          customer,
          owner,
          invoice: linkedInvoice || {},
        });

        if (pdfResult && pdfResult.filePath) {
          await run('UPDATE payments_receipts SET pdf_path = ? WHERE id = ?', [
            pdfResult.filePath,
            receiptId,
          ]);
        }
      } catch (pdfErr) {
        console.error('Failed to generate Receipt PDF:', pdfErr);
      }
    }

    res.status(201).json({
      success: true,
      data: {
        id: receiptId,
        receipt_number: receiptNumber,
        total_settlement_paise: effectiveTotal,
        amount_received_paise: freshBankReceived,
        credit_applied_paise: appliedCredit,
        prior_credit_paise: priorCreditPaise,
        credit_balance_after_paise: creditBalanceAfterPaise,
        excess_amount_paise: freshReceipt?.excess_amount_paise || 0,
        tds_amount_paise: tdsRecord ? tdsRecord.tds_amount_paise : 0,
        tds_record: tdsRecord,
        pdf_path: pdfResult?.filePath || null,
      },
      message: `${isPureCredit ? 'Credit Settlement' : 'Receipt'} ${receiptNumber} recorded successfully`,
    });
  } catch (error) {
    console.error('Error creating receipt:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * GET /api/receipts/:id/pdf - Stream receipt PDF
 */
export const downloadPdf = async (req, res) => {
  try {
    const { id } = req.params;
    const receipt = await get(
      `SELECT 
        pr.*,
        c.company_name as customer_name,
        c.email as customer_email,
        c.address as customer_address,
        o.name as owner_name,
        o.invoice_suffix as owner_suffix,
        o.address as owner_address,
        o.pan as owner_pan,
        o.bank_details as owner_bank_details,
        i.invoice_number,
        i.invoice_date,
        i.billing_month,
        i.total_amount_paise as invoice_total_paise,
        (SELECT GROUP_CONCAT(item_name, ';;') FROM invoice_items WHERE invoice_id = i.id) as item_names_concat
      FROM payments_receipts pr
      JOIN customers c ON pr.customer_id = c.id
      JOIN owners o ON pr.owner_id = o.id
      LEFT JOIN invoices i ON pr.invoice_id = i.id
      WHERE pr.id = ?`,
      [id]
    );

    if (!receipt) {
      return res.status(404).json({ success: false, message: 'Receipt not found' });
    }

    if (receipt.payment_mode === 'Credit' || (receipt.amount_received_paise === 0 && receipt.credit_applied_paise > 0)) {
      return res.status(400).json({ success: false, message: 'PDF receipt generation is disabled for Credit settlements.' });
    }

    let filePath = receipt.pdf_path;
    if (!filePath || !fs.existsSync(filePath)) {
      // Regenerate on demand
      const customer = {
        company_name: receipt.customer_name,
        email: receipt.customer_email,
        address: receipt.customer_address,
      };
      const owner = {
        name: receipt.owner_name,
        invoice_suffix: receipt.owner_suffix,
        address: receipt.owner_address,
        pan: receipt.owner_pan,
        bank_details: receipt.owner_bank_details,
      };
      const invoice = receipt.invoice_number
        ? {
          invoice_number: receipt.invoice_number,
          invoice_date: receipt.invoice_date,
          billing_month: receipt.billing_month,
          total_amount_paise: receipt.invoice_total_paise,
          item_names_concat: receipt.item_names_concat,
        }
        : null;

      const result = await generateReceiptPDF({
        id: receipt.id,
        receipt_number: receipt.receipt_number,
        payment_date: receipt.payment_date,
        payment_mode: receipt.payment_mode,
        reference_number: receipt.reference_number || '',
        description: receipt.description,
        total_settlement_paise: receipt.total_settlement_paise,
        amount_received_paise: receipt.amount_received_paise,
        credit_applied_paise: receipt.credit_applied_paise || 0,
        excess_amount_paise: receipt.excess_amount_paise || 0,
        tds_amount_paise: receipt.tds_amount_paise,
        customer,
        owner,
        invoice,
      });

      filePath = result.filePath;
      await run('UPDATE payments_receipts SET pdf_path = ? WHERE id = ?', [filePath, receipt.id]);
    }

    const ownerWords = (receipt.owner_name || '').trim().split(/\s+/).filter(Boolean);
    const ownerFirstTwo = (ownerWords.length >= 2 ? `${ownerWords[0]} ${ownerWords[1]}` : (ownerWords[0] || 'Owner')).replace(/[\\/:*?"<>|]/g, '');
    const pDate = receipt.payment_date ? new Date(receipt.payment_date) : new Date();
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const year = !isNaN(pDate.getFullYear()) ? pDate.getFullYear() : '2026';
    const shortMonthStr = !isNaN(pDate.getMonth()) ? monthNames[pDate.getMonth()] : 'Nov';
    const safeNum = String(receipt.receipt_number || receipt.id).replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = `${safeNum}_${ownerFirstTwo}_${shortMonthStr}_${year}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  } catch (error) {
    console.error('Error downloading receipt PDF:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getReceiptEmailTemplate = async (receipt, customer) => {
  let monthStr = '';
  if (receipt.description) {
    const match = receipt.description.match(/(?:Month of\s+)([A-Za-z]+\s+\d{4})/i);
    if (match) {
      monthStr = match[1];
    }
  }
  if (!monthStr && receipt.payment_date) {
    const [y, m] = receipt.payment_date.split('-');
    const d = new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1);
    monthStr = d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  }
  if (!monthStr) {
    monthStr = new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' });
  }

  const subjectRow = await get("SELECT value FROM settings WHERE key = 'receipt_email_subject_template'");
  const bodyRow = await get("SELECT value FROM settings WHERE key = 'receipt_email_body_template'");

  const defaultSubject = "Payment Receipt for {month} from Y's Rialto";
  const defaultBody = `Dear Sir/Madam, 

Greetings of the day.

Please find attached the official Payment Receipt for your reference.

Thank you for your prompt payment for the Month of {month}.

In case of any query on this receipt, please contact rental@ysrialto.com duly mentioning the receipt number.

Thanking you with best regards

Mohammed Yaser Panakkat
Mobile No: +91 9633404080
Whats App No (UAE Contact No) : +97150 4000674`;

  let subject = subjectRow?.value || defaultSubject;
  let body = bodyRow?.value || defaultBody;

  const totalPaise = (receipt.amount_received_paise || 0) + (receipt.credit_applied_paise || 0);
  const formattedAmount = (totalPaise / 100).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });

  subject = subject
    .replace(/{month}/g, monthStr)
    .replace(/{receipt_number}/g, receipt.receipt_number || '')
    .replace(/{customer_name}/g, customer?.company_name || receipt.customer_name || '')
    .replace(/{payment_date}/g, receipt.payment_date || '')
    .replace(/{amount}/g, `₹${formattedAmount}`);

  body = body
    .replace(/{month}/g, monthStr)
    .replace(/{receipt_number}/g, receipt.receipt_number || '')
    .replace(/{customer_name}/g, customer?.company_name || receipt.customer_name || '')
    .replace(/{payment_date}/g, receipt.payment_date || '')
    .replace(/{amount}/g, `₹${formattedAmount}`);

  const ownerWords = (receipt.owner_name || '').trim().split(/\s+/).filter(Boolean);
  const ownerFirstTwo = (ownerWords.length >= 2 ? `${ownerWords[0]} ${ownerWords[1]}` : (ownerWords[0] || 'Owner')).replace(/[\\/:*?"<>|]/g, '');
  const pDate = receipt.payment_date ? new Date(receipt.payment_date) : new Date();
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const year = !isNaN(pDate.getFullYear()) ? pDate.getFullYear() : '2026';
  const shortMonthStr = !isNaN(pDate.getMonth()) ? monthNames[pDate.getMonth()] : 'Nov';
  const safeNum = String(receipt.receipt_number || receipt.id).replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${safeNum}_${ownerFirstTwo}_${shortMonthStr}_${year}.pdf`;

  return { subject, body, monthStr, filename };
};

/**
 * GET /api/receipts/:id/email-preview
 */
export const getReceiptEmailPreview = async (req, res) => {
  try {
    const { id } = req.params;
    const receipt = await get(
      `SELECT 
        pr.*,
        c.company_name as customer_name,
        c.email as customer_email,
        o.name as owner_name,
        i.invoice_number
      FROM payments_receipts pr
      JOIN customers c ON pr.customer_id = c.id
      JOIN owners o ON pr.owner_id = o.id
      LEFT JOIN invoices i ON pr.invoice_id = i.id
      WHERE pr.id = ?`,
      [id]
    );

    if (!receipt) {
      return res.status(404).json({ success: false, message: 'Receipt not found' });
    }

    const customer = { company_name: receipt.customer_name, email: receipt.customer_email };
    const smtpSettings = await getSmtpSettings();
    const template = await getReceiptEmailTemplate(receipt, customer);

    res.json({
      success: true,
      data: {
        from: smtpSettings.from,
        from_name: smtpSettings.fromName,
        to: receipt.customer_email || '',
        customer_name: receipt.customer_name || '',
        subject: template.subject,
        body: template.body,
        attachment_filename: template.filename,
        receipt_number: receipt.receipt_number,
        payment_date: receipt.payment_date,
        amount_received_paise: receipt.amount_received_paise,
      },
    });
  } catch (error) {
    console.error('Error fetching receipt email preview:', error);
    res.status(500).json({ success: false, message: 'Failed to generate receipt email preview', error: error.message });
  }
};

/**
 * POST /api/receipts/:id/send-email - Email single receipt
 */
export const sendReceiptEmail = async (req, res) => {
  try {
    const { id } = req.params;
    const { recipient_email, custom_subject, custom_body } = req.body;

    const receipt = await get(
      `SELECT 
        pr.*,
        c.company_name as customer_name,
        c.email as customer_email,
        o.name as owner_name,
        i.invoice_number
      FROM payments_receipts pr
      JOIN customers c ON pr.customer_id = c.id
      JOIN owners o ON pr.owner_id = o.id
      LEFT JOIN invoices i ON pr.invoice_id = i.id
      WHERE pr.id = ?`,
      [id]
    );

    if (!receipt) {
      return res.status(404).json({ success: false, message: 'Receipt not found' });
    }

    if (receipt.payment_mode === 'Credit' || (receipt.amount_received_paise === 0 && receipt.credit_applied_paise > 0)) {
      return res.status(400).json({ success: false, message: 'Emailing is disabled for Credit settlements.' });
    }

    const email = recipient_email || receipt.customer_email;
    if (!email) {
      return res.status(400).json({ success: false, message: 'Recipient email is required' });
    }

    // Ensure PDF exists
    let filePath = receipt.pdf_path;
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(400).json({ success: false, message: 'Receipt PDF is missing. Please regenerate.' });
    }

    const customer = { company_name: receipt.customer_name, email: receipt.customer_email };
    const template = await getReceiptEmailTemplate(receipt, customer);

    const subject = custom_subject || template.subject;
    const body = custom_body || template.body;
    const fileName = template.filename;

    const attachments = [
      {
        filename: fileName,
        path: filePath,
        contentType: 'application/pdf',
      },
    ];

    const result = await sendEmail({
      to: email,
      subject,
      text: body,
      attachments,
    });

    if (result.success) {
      await run(
        `UPDATE payments_receipts SET 
          email_status = 'sent',
          emailed_at = CURRENT_TIMESTAMP
        WHERE id = ?`,
        [receipt.id]
      );

      return res.json({ success: true, message: `Receipt sent to ${email}` });
    } else {
      return res.status(500).json({ success: false, message: result.error || 'Failed to send email' });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * POST /api/receipts/bulk-email - Send consolidated receipts email
 */
export const sendBulkReceiptEmail = async (req, res) => {
  try {
    const { receipt_ids, recipient_email, to, cc, custom_subject, subject: bodySubject, custom_body, body: bodyText } = req.body;

    if (!receipt_ids || !Array.isArray(receipt_ids) || receipt_ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Please select at least one receipt' });
    }

    const placeholders = receipt_ids.map(() => '?').join(',');
    const receipts = await all(
      `SELECT 
        pr.*,
        c.company_name as customer_name,
        c.email as customer_email,
        o.name as owner_name
      FROM payments_receipts pr
      JOIN customers c ON pr.customer_id = c.id
      JOIN owners o ON pr.owner_id = o.id
      WHERE pr.id IN (${placeholders})`,
      receipt_ids
    );

    if (receipts.length === 0) {
      return res.status(404).json({ success: false, message: 'No valid receipts found' });
    }

    // Verify all receipts belong to the same tenant (customer isolation)
    const customerIds = new Set(receipts.map((r) => r.customer_id));
    if (customerIds.size > 1) {
      return res.status(400).json({
        success: false,
        message: 'All selected receipts must belong to the same tenant for a consolidated email.',
      });
    }

    const email = recipient_email || to || receipts[0].customer_email;
    if (!email) {
      return res.status(400).json({ success: false, message: 'Recipient email is required' });
    }

    const attachments = [];
    for (const r of receipts) {
      let filePath = r.pdf_path;
      if (!filePath || !fs.existsSync(filePath)) {
        try {
          const genResult = await generateReceiptPDF(r.id);
          filePath = typeof genResult === 'object' && genResult.filePath ? String(genResult.filePath) : String(genResult);
          await run('UPDATE payments_receipts SET pdf_path = ? WHERE id = ?', [filePath, r.id]);
        } catch (pdfErr) {
          console.error(`Error regenerating PDF for receipt ${r.id}:`, pdfErr);
        }
      }

      if (filePath && fs.existsSync(filePath)) {
        const ownerWords = (r.owner_name || '').trim().split(/\s+/).filter(Boolean);
        const ownerFirstTwo = (ownerWords.length >= 2 ? `${ownerWords[0]} ${ownerWords[1]}` : (ownerWords[0] || 'Owner')).replace(/[\\/:*?"<>|]/g, '');
        const pDate = r.payment_date ? new Date(r.payment_date) : new Date();
        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const year = !isNaN(pDate.getFullYear()) ? pDate.getFullYear() : '2026';
        const shortMonthStr = !isNaN(pDate.getMonth()) ? monthNames[pDate.getMonth()] : 'Nov';
        const safeNum = String(r.receipt_number || r.id).replace(/[^a-zA-Z0-9_-]/g, '_');
        const fileName = `${safeNum}_${ownerFirstTwo}_${shortMonthStr}_${year}.pdf`;

        attachments.push({
          filename: fileName,
          path: filePath,
          contentType: 'application/pdf',
        });
      }
    }

    if (attachments.length === 0) {
      return res.status(400).json({ success: false, message: 'No PDF files found or generated for selected receipts' });
    }

    const receiptNums = receipts.map((r) => r.receipt_number).join(', ');
    
    // Determine month from first receipt
    let bulkMonth = '';
    if (receipts[0].description) {
      const match = receipts[0].description.match(/(?:Month of\s+)([A-Za-z]+\s+\d{4})/i);
      if (match) bulkMonth = match[1];
    }
    if (!bulkMonth && receipts[0].payment_date) {
      const [y, m] = receipts[0].payment_date.split('-');
      const d = new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1);
      bulkMonth = d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    }
    if (!bulkMonth) {
      bulkMonth = new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' });
    }

    const subjectRow = await get("SELECT value FROM settings WHERE key = 'receipt_email_subject_template'");
    const bodyRow = await get("SELECT value FROM settings WHERE key = 'receipt_email_body_template'");

    let defaultSub = subjectRow?.value
      ? subjectRow.value
          .replace(/{month}/g, bulkMonth)
          .replace(/{receipt_number}/g, receiptNums)
          .replace(/{customer_name}/g, receipts[0].customer_name || '')
      : `Payment Receipts (${receipts.length}) from Y's Rialto`;

    let defaultTxt = bodyRow?.value
      ? bodyRow.value
          .replace(/{month}/g, bulkMonth)
          .replace(/{receipt_number}/g, receiptNums)
          .replace(/{customer_name}/g, receipts[0].customer_name || '')
      : `Dear ${receipts[0].customer_name},\n\nPlease find attached ${receipts.length} Payment Receipt(s) [${receiptNums}] from Y's Rialto.\n\nThank you for your business.\n\nBest regards,\nY's Rialto Management`;

    const subject = custom_subject || bodySubject || defaultSub;
    const body = custom_body || bodyText || defaultTxt;

    const result = await sendEmail({
      to: email,
      cc: cc || undefined,
      subject,
      text: body,
      attachments,
    });

    if (result.success) {
      await run(
        `UPDATE payments_receipts SET 
          email_status = 'sent',
          emailed_at = CURRENT_TIMESTAMP
        WHERE id IN (${placeholders})`,
        receipt_ids
      );

      return res.json({
        success: true,
        message: `Successfully sent ${receipts.length} receipt(s) to ${email}`,
      });
    } else {
      return res.status(500).json({ success: false, message: result.error || 'Failed to send bulk email' });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Helper to thoroughly delete receipt PDF file(s) from disk
const deleteReceiptPdfFiles = (receipt) => {
  if (!receipt) return;
  try {
    // 1. Direct path from DB
    if (receipt.pdf_path) {
      try {
        const directPath = path.isAbsolute(receipt.pdf_path) ? receipt.pdf_path : path.resolve(receipt.pdf_path);
        if (fs.existsSync(directPath)) {
          fs.unlinkSync(directPath);
          console.log(`Deleted receipt PDF (direct): ${directPath}`);
        }
      } catch (e) {
        console.error('Error deleting receipt.pdf_path:', e);
      }
    }

    // 2. Scan receipts storage directory for any matching receipt files
    const storageDir = config.storageDir || path.resolve('storage');
    const receiptsDir = path.resolve(storageDir, 'receipts');
    const altDir = path.resolve('server', 'storage', 'receipts');
    const dirsToCheck = Array.from(new Set([receiptsDir, altDir])).filter((d) => fs.existsSync(d));

    const safeNum = String(receipt.receipt_number || receipt.id).replace(/[^a-zA-Z0-9_-]/g, '_');
    for (const dir of dirsToCheck) {
      const files = fs.readdirSync(dir);
      for (const file of files) {
        // Match: 301M_*.pdf, Receipt_301M.pdf, 301M.pdf, Receipt_301M_*.pdf
        if (
          file.startsWith(`${safeNum}_`) ||
          file === `${safeNum}.pdf` ||
          file === `Receipt_${safeNum}.pdf` ||
          file.startsWith(`Receipt_${safeNum}`)
        ) {
          const filePath = path.join(dir, file);
          try {
            if (fs.existsSync(filePath)) {
              fs.unlinkSync(filePath);
              console.log(`Deleted matching receipt PDF on disk: ${filePath}`);
            }
          } catch (err) {
            console.error(`Error deleting receipt file ${filePath}:`, err);
          }
        }
      }
    }
  } catch (err) {
    console.error('Error in deleteReceiptPdfFiles:', err);
  }
};

/**
 * PUT /api/receipts/:id - Update receipt details and regenerate PDF
 */
export const updateReceipt = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      payment_date,
      payment_mode,
      reference_number,
      description,
      amount_received_paise,
      credit_applied_paise,
    } = req.body;

    const receipt = await get('SELECT * FROM payments_receipts WHERE id = ?', [id]);
    if (!receipt) {
      return res.status(404).json({ success: false, message: 'Receipt not found' });
    }

    const isCredit =
      receipt.payment_mode === 'Credit' ||
      String(receipt.receipt_number || '').startsWith('CR-') ||
      (receipt.amount_received_paise === 0 && receipt.credit_applied_paise > 0);

    let newReceiptNumber = receipt.receipt_number;
    if (req.body.receipt_number && req.body.receipt_number.trim() && req.body.receipt_number.trim() !== receipt.receipt_number) {
      const cleanNum = req.body.receipt_number.trim();
      const dup = await get('SELECT id FROM payments_receipts WHERE receipt_number = ? AND id != ?', [cleanNum, id]);
      if (dup) {
        return res.status(400).json({ success: false, message: `Receipt number "${cleanNum}" already exists` });
      }
      newReceiptNumber = cleanNum;
    }

    const newPaymentDate = payment_date || receipt.payment_date;
    const newPaymentMode = isCredit ? 'Credit' : (payment_mode || receipt.payment_mode || 'Bank Transfer');
    const newRefNumber = reference_number !== undefined ? (reference_number?.trim() || null) : receipt.reference_number;
    const newDescription = description !== undefined ? (description?.trim() || null) : receipt.description;

    let newAmountReceived = receipt.amount_received_paise;
    if (!isCredit && amount_received_paise !== undefined) {
      newAmountReceived = Math.max(0, parseInt(amount_received_paise, 10) || 0);
    } else if (isCredit) {
      newAmountReceived = 0;
    }

    const oldCreditApplied = receipt.credit_applied_paise || 0;
    let newCreditApplied = oldCreditApplied;
    if (credit_applied_paise !== undefined) {
      newCreditApplied = Math.max(0, parseInt(credit_applied_paise, 10) || 0);
    }

    // If credit applied was reduced, return the balance to customer's available bank_credits
    if (newCreditApplied < oldCreditApplied) {
      const restoreDiff = oldCreditApplied - newCreditApplied;
      const usedCredits = await all(
        'SELECT * FROM bank_credits WHERE customer_id = ? AND owner_id = ? AND used_amount_paise > 0 ORDER BY id DESC',
        [receipt.customer_id, receipt.owner_id]
      );
      let remRestore = restoreDiff;
      for (const cr of usedCredits) {
        if (remRestore <= 0) break;
        const restore = Math.min(cr.used_amount_paise, remRestore);
        await run(
          'UPDATE bank_credits SET used_amount_paise = used_amount_paise - ?, balance_amount_paise = balance_amount_paise + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
          [restore, restore, cr.id]
        );
        remRestore -= restore;
      }
      if (remRestore > 0) {
        await run(
          `INSERT INTO bank_credits (
            customer_id, owner_id, receipt_id, credit_amount_paise, used_amount_paise, balance_amount_paise, source_type, notes
          ) VALUES (?, ?, ?, ?, 0, ?, 'credit_adjustment', ?)`,
          [
            receipt.customer_id,
            receipt.owner_id,
            receipt.id,
            remRestore,
            remRestore,
            `Credit balance returned from editing Receipt #${receipt.receipt_number}`,
          ]
        );
      }
    } else if (newCreditApplied > oldCreditApplied) {
      // If credit applied was increased, deduct difference from customer's available bank_credits
      const additionalCredit = newCreditApplied - oldCreditApplied;
      const availRow = await get(
        'SELECT COALESCE(SUM(balance_amount_paise), 0) as total FROM bank_credits WHERE customer_id = ? AND owner_id = ? AND balance_amount_paise > 0',
        [receipt.customer_id, receipt.owner_id]
      );
      const avail = availRow?.total || 0;
      if (avail < additionalCredit) {
        return res.status(400).json({
          success: false,
          message: `Insufficient customer credit balance. Available: ₹${(avail / 100).toFixed(2)}, Requested additional: ₹${(additionalCredit / 100).toFixed(2)}`,
        });
      }
      const availCredits = await all(
        'SELECT * FROM bank_credits WHERE customer_id = ? AND owner_id = ? AND balance_amount_paise > 0 ORDER BY id ASC',
        [receipt.customer_id, receipt.owner_id]
      );
      let remUse = additionalCredit;
      for (const cr of availCredits) {
        if (remUse <= 0) break;
        const use = Math.min(cr.balance_amount_paise, remUse);
        await run(
          'UPDATE bank_credits SET used_amount_paise = used_amount_paise + ?, balance_amount_paise = balance_amount_paise - ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
          [use, use, cr.id]
        );
        remUse -= use;
      }
    }

    const newTotalSettlement = newAmountReceived + newCreditApplied;

    await run(
      `UPDATE payments_receipts SET 
        receipt_number = ?,
        payment_date = ?,
        payment_mode = ?,
        reference_number = ?,
        description = ?,
        amount_received_paise = ?,
        credit_applied_paise = ?,
        total_settlement_paise = ?,
        updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        newReceiptNumber,
        newPaymentDate,
        newPaymentMode,
        newRefNumber,
        newDescription,
        newAmountReceived,
        newCreditApplied,
        newTotalSettlement,
        id,
      ]
    );

    // If invoice is linked, synchronize invoice state, paid totals, and excess credits
    if (receipt.invoice_id) {
      await syncInvoicePaymentState(receipt.invoice_id);
    }

    // PDF Regeneration (For non-credit receipts)
    let newPdfPath = receipt.pdf_path;
    if (!isCredit) {
      // 1. Delete old PDF file(s) on disk
      deleteReceiptPdfFiles(receipt);

      // 2. Fetch fresh updated receipt & master info
      const freshReceipt = await get('SELECT * FROM payments_receipts WHERE id = ?', [id]);
      const customer = await get('SELECT * FROM customers WHERE id = ?', [receipt.customer_id]);
      const owner = await get('SELECT * FROM owners WHERE id = ?', [receipt.owner_id]);
      const linkedInvoice = receipt.invoice_id
        ? await get('SELECT * FROM invoices WHERE id = ?', [receipt.invoice_id])
        : null;

      try {
        const pdfResult = await generateReceiptPDF({
          id: freshReceipt.id,
          receipt_number: freshReceipt.receipt_number,
          payment_date: freshReceipt.payment_date,
          payment_mode: freshReceipt.payment_mode,
          reference_number: freshReceipt.reference_number || '',
          description: freshReceipt.description,
          total_settlement_paise: freshReceipt.total_settlement_paise,
          amount_received_paise: freshReceipt.amount_received_paise,
          credit_applied_paise: freshReceipt.credit_applied_paise,
          excess_amount_paise: freshReceipt?.excess_amount_paise || 0,
          customer,
          owner,
          invoice: linkedInvoice || {},
        });

        if (pdfResult && pdfResult.filePath) {
          newPdfPath = pdfResult.filePath;
          await run('UPDATE payments_receipts SET pdf_path = ? WHERE id = ?', [newPdfPath, id]);
        }
      } catch (pdfErr) {
        console.error('Failed to regenerate Receipt PDF on update:', pdfErr);
      }
    }

    const updated = await get('SELECT * FROM payments_receipts WHERE id = ?', [id]);

    res.json({
      success: true,
      message: `Receipt ${receipt.receipt_number} updated and PDF regenerated successfully`,
      data: updated,
    });
  } catch (error) {
    console.error('Error updating receipt:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * DELETE /api/receipts/:id - Delete receipt and rollback invoice balance
 */
export const deleteReceipt = async (req, res) => {
  try {
    const { id } = req.params;
    const receipt = await get('SELECT * FROM payments_receipts WHERE id = ?', [id]);
    if (!receipt) {
      return res.status(404).json({ success: false, message: 'Receipt not found' });
    }

    const linkedInvoiceId = receipt.invoice_id;

    // 1. Rollback any applied Credits
    if (receipt.credit_applied_paise > 0) {
      const usedCredits = await all(
        'SELECT * FROM bank_credits WHERE customer_id = ? AND owner_id = ? AND used_amount_paise > 0 ORDER BY id DESC',
        [receipt.customer_id, receipt.owner_id]
      );
      let remRestore = receipt.credit_applied_paise;
      for (const cr of usedCredits) {
        if (remRestore <= 0) break;
        const restore = Math.min(cr.used_amount_paise, remRestore);
        await run(
          'UPDATE bank_credits SET used_amount_paise = used_amount_paise - ?, balance_amount_paise = balance_amount_paise + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
          [restore, restore, cr.id]
        );
        remRestore -= restore;
      }
    }

    // 2. Delete any excess credits generated by this receipt
    await run('DELETE FROM bank_credits WHERE receipt_id = ? AND source_type = "excess_payment"', [id]);

    // 3. Unlink receipt from TDS record if invoice exists, or delete if orphan receipt TDS
    await run('UPDATE tds_records SET receipt_id = NULL WHERE receipt_id = ? AND invoice_id IS NOT NULL', [id]);
    await run('DELETE FROM tds_records WHERE receipt_id = ? AND (invoice_id IS NULL OR invoice_id = "")', [id]);

    // 4. Thoroughly delete receipt PDF file(s) from disk
    deleteReceiptPdfFiles(receipt);

    // 5. Delete receipt record
    await run('DELETE FROM payments_receipts WHERE id = ?', [id]);

    // 6. Synchronize invoice if it was linked
    if (linkedInvoiceId) {
      await syncInvoicePaymentState(linkedInvoiceId);
    }

    res.json({ success: true, message: `Receipt ${receipt.receipt_number} deleted successfully` });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * PUT /api/receipts/:id/link-invoice - Link an existing receipt to an invoice (or unlink)
 */
export const linkInvoice = async (req, res) => {
  try {
    const { id } = req.params;
    const { invoice_id } = req.body;

    const receipt = await get('SELECT * FROM payments_receipts WHERE id = ?', [id]);
    if (!receipt) {
      return res.status(404).json({ success: false, message: 'Receipt not found' });
    }

    const oldInvoiceId = receipt.invoice_id;

    let linkedInvoice = null;

    if (invoice_id) {
      linkedInvoice = await get('SELECT * FROM invoices WHERE id = ?', [invoice_id]);
      if (!linkedInvoice) {
        return res.status(404).json({ success: false, message: 'Selected invoice not found' });
      }

      // Customer & owner match validation
      if (linkedInvoice.customer_id !== receipt.customer_id || linkedInvoice.owner_id !== receipt.owner_id) {
        return res.status(400).json({
          success: false,
          message: 'Selected invoice belongs to a different tenant or owner.',
        });
      }

      const tdsRateRow = await get("SELECT value FROM settings WHERE key = 'default_tds_rate'");
      const tdsRateFrac = parseFloat(tdsRateRow?.value || '31.2') / 100;
      const invoiceTds = linkedInvoice.tds_amount_paise || Math.round((linkedInvoice.total_amount_paise || 0) * tdsRateFrac);
      const netDue = Math.max(0, linkedInvoice.total_amount_paise - invoiceTds - (linkedInvoice.paid_amount_paise || 0));

      if (linkedInvoice.id !== oldInvoiceId && linkedInvoice.status === 'paid' && netDue <= 0) {
        return res.status(400).json({
          success: false,
          message: `Invoice ${linkedInvoice.invoice_number} is already fully paid.`,
        });
      }

      // Link to new invoice
      await run('UPDATE payments_receipts SET invoice_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
        invoice_id,
        id,
      ]);

      // If a TDS record exists for this invoice, keep receipt_id linked
      const existingTds = await get('SELECT * FROM tds_records WHERE invoice_id = ?', [invoice_id]);
      if (existingTds) {
        await run('UPDATE tds_records SET receipt_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
          id,
          existingTds.id,
        ]);
      }

      // Synchronize the linked invoice's state across all linked receipts
      await syncInvoicePaymentState(invoice_id);
    } else {
      // Unlink to direct
      await run('UPDATE payments_receipts SET invoice_id = NULL, excess_amount_paise = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [id]);
      await run('UPDATE tds_records SET receipt_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE receipt_id = ?', [id]);
      await run('DELETE FROM bank_credits WHERE receipt_id = ? AND source_type = "excess_payment"', [id]);
    }

    // If previously linked to another invoice, synchronize that old invoice
    if (oldInvoiceId && oldInvoiceId !== invoice_id) {
      await syncInvoicePaymentState(oldInvoiceId);
    }

    // Regenerate Receipt PDF with updated invoice info
    const freshReceipt = await get('SELECT * FROM payments_receipts WHERE id = ?', [id]);
    const customer = await get('SELECT * FROM customers WHERE id = ?', [receipt.customer_id]);
    const owner = await get('SELECT * FROM owners WHERE id = ?', [receipt.owner_id]);

    let pdfResult = null;
    try {
      pdfResult = await generateReceiptPDF({
        id: receipt.id,
        receipt_number: receipt.receipt_number,
        payment_date: receipt.payment_date,
        payment_mode: receipt.payment_mode,
        reference_number: receipt.reference_number || '',
        description: receipt.description,
        total_settlement_paise: receipt.total_settlement_paise,
        amount_received_paise: receipt.amount_received_paise,
        credit_applied_paise: receipt.credit_applied_paise || 0,
        excess_amount_paise: freshReceipt?.excess_amount_paise || 0,
        tds_amount_paise: receipt.tds_amount_paise,
        customer,
        owner,
        invoice: linkedInvoice || {},
      });

      if (pdfResult?.filePath) {
        await run('UPDATE payments_receipts SET pdf_path = ? WHERE id = ?', [pdfResult.filePath, receipt.id]);
      }
    } catch (pdfErr) {
      console.error('Error updating receipt PDF on link:', pdfErr);
    }

    const updated = await get('SELECT * FROM payments_receipts WHERE id = ?', [id]);
    res.json({
      success: true,
      data: updated,
      message: invoice_id
        ? `Receipt ${receipt.receipt_number} linked to invoice ${linkedInvoice?.invoice_number} successfully!`
        : `Receipt ${receipt.receipt_number} unlinked to Direct.`,
    });
  } catch (error) {
    console.error('Error linking invoice to receipt:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * GET /api/receipts/credits/all - Get all Credits
 */
export const getAllCredits = async (req, res) => {
  try {
    const { customer_id, owner_id, page, limit } = req.query;
    let sql = `
      SELECT bc.*, c.company_name as customer_name, o.name as owner_name, o.invoice_suffix as owner_suffix, pr.receipt_number
      FROM bank_credits bc
      JOIN customers c ON bc.customer_id = c.id
      JOIN owners o ON bc.owner_id = o.id
      LEFT JOIN payments_receipts pr ON bc.receipt_id = pr.id
      WHERE 1=1
    `;
    const params = [];
    if (customer_id) {
      sql += ' AND bc.customer_id = ?';
      params.push(customer_id);
    }
    if (owner_id) {
      sql += ' AND bc.owner_id = ?';
      params.push(owner_id);
    }
    sql += ' ORDER BY bc.id DESC';
    const credits = await all(sql, params);

    const total = credits.length;
    const isAll = String(limit).toLowerCase() === 'all' || (!page && !limit);
    const limitNum = isAll ? total : Math.max(1, parseInt(limit, 10) || 25);
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const totalPages = isAll || total === 0 ? 1 : Math.ceil(total / limitNum);

    const startIndex = (pageNum - 1) * limitNum;
    const pagedCredits = isAll ? credits : credits.slice(startIndex, startIndex + limitNum);

    res.json({
      success: true,
      data: pagedCredits,
      pagination: {
        total,
        page: isAll ? 1 : pageNum,
        limit: limitNum,
        totalPages,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * GET /api/receipts/credits/customer/:customerId - Get available Credits for a customer
 */
export const getCustomerCredits = async (req, res) => {
  try {
    const { customerId } = req.params;
    const { owner_id } = req.query;
    let sql = `
      SELECT bc.*, o.name as owner_name, o.invoice_suffix as owner_suffix, pr.receipt_number
      FROM bank_credits bc
      JOIN owners o ON bc.owner_id = o.id
      LEFT JOIN payments_receipts pr ON bc.receipt_id = pr.id
      WHERE bc.customer_id = ? AND bc.balance_amount_paise > 0
    `;
    const params = [customerId];
    if (owner_id) {
      sql += ' AND bc.owner_id = ?';
      params.push(owner_id);
    }
    sql += ' ORDER BY bc.id DESC';
    const credits = await all(sql, params);
    const totalCreditPaise = credits.reduce((sum, c) => sum + (c.balance_amount_paise || 0), 0);
    res.json({ success: true, data: credits, totalCreditPaise });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

