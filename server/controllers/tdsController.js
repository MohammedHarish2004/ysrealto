import { all, get, run } from '../database/db.js';
import { generateNextTdsNumber, syncInvoicePaymentState } from './receiptController.js';

/**
 * GET /api/tds - List all TDS records with filters & summary stats (Latest first)
 */
export const getAll = async (req, res) => {
  try {
    const { status, customer_id, owner_id, search, date_from, date_to, from_date, to_date, page, limit } = req.query;
    const effectiveFrom = date_from || from_date;
    const effectiveTo = date_to || to_date;

    let query = `
      SELECT 
        t.*,
        c.company_name as customer_name,
        c.email as customer_email,
        o.name as owner_name,
        o.invoice_suffix as owner_suffix,
        o.pan as owner_pan,
        o.bank_details as owner_bank_details,
        pr.id as receipt_id,
        pr.receipt_number,
        COALESCE(t.tds_date, pr.payment_date, t.created_at) as payment_date,
        pr.payment_mode as receipt_payment_mode,
        pr.description as receipt_description,
        pr.total_settlement_paise,
        pr.amount_received_paise,
        COALESCE(t.invoice_id, pr.invoice_id) as invoice_id,
        i.invoice_number,
        i.billing_month,
        i.total_amount_paise as invoice_total_amount_paise,
        i.paid_amount_paise as invoice_paid_amount_paise
      FROM tds_records t
      JOIN customers c ON t.customer_id = c.id
      JOIN owners o ON t.owner_id = o.id
      LEFT JOIN payments_receipts pr ON t.receipt_id = pr.id
      LEFT JOIN invoices i ON COALESCE(t.invoice_id, pr.invoice_id) = i.id
      WHERE 1=1
    `;
    const params = [];

    if (status && status !== 'all') {
      query += ` AND t.status = ?`;
      params.push(status);
    }
    if (customer_id) {
      query += ` AND t.customer_id = ?`;
      params.push(customer_id);
    }
    if (owner_id) {
      query += ` AND t.owner_id = ?`;
      params.push(owner_id);
    }
    if (effectiveFrom) {
      query += ` AND COALESCE(t.tds_date, pr.payment_date, t.created_at) >= ?`;
      params.push(effectiveFrom);
    }
    if (effectiveTo) {
      query += ` AND COALESCE(t.tds_date, pr.payment_date, t.created_at) <= ?`;
      params.push(effectiveTo);
    }
    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      query += ` AND (t.tds_number LIKE ? OR t.certificate_number LIKE ? OR c.company_name LIKE ? OR o.name LIKE ? OR pr.receipt_number LIKE ? OR i.invoice_number LIKE ?)`;
      params.push(term, term, term, term, term, term);
    }

    // Strict Latest First
    query += ` ORDER BY t.id DESC`;

    const records = await all(query, params);

    // Calculate aggregated metrics
    const statsRow = await get(`
      SELECT 
        COUNT(id) as total_count,
        COALESCE(SUM(tds_amount_paise), 0) as total_tds_paise,
        COALESCE(SUM(CASE WHEN status != 'certificate_received' THEN outstanding_amount_paise ELSE 0 END), 0) as active_withheld_tds_paise,
        COALESCE(SUM(outstanding_amount_paise), 0) as outstanding_tds_paise,
        COALESCE(SUM(CASE WHEN status = 'certificate_received' THEN tds_amount_paise ELSE 0 END), 0) as settled_tds_paise,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as count_pending,
        SUM(CASE WHEN status = 'reflected' THEN 1 ELSE 0 END) as count_reflected,
        SUM(CASE WHEN status = 'certificate_received' THEN 1 ELSE 0 END) as count_settled
      FROM tds_records
    `);

    // Fetch total active TDS credit balance across all customers
    const creditStats = await get(`
      SELECT COALESCE(SUM(balance_amount_paise), 0) as total_tds_credit_paise,
             COUNT(id) as total_credits_count
      FROM tds_credits
      WHERE balance_amount_paise > 0
    `);

    const total = records.length;
    const isAll = String(limit).toLowerCase() === 'all' || (!page && !limit);
    const limitNum = isAll ? total : Math.max(1, parseInt(limit, 10) || 25);
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const totalPages = isAll || total === 0 ? 1 : Math.ceil(total / limitNum);

    const startIndex = (pageNum - 1) * limitNum;
    const pagedRecords = isAll ? records : records.slice(startIndex, startIndex + limitNum);

    res.json({
      success: true,
      data: pagedRecords,
      pagination: {
        total,
        page: isAll ? 1 : pageNum,
        limit: limitNum,
        totalPages,
      },
      stats: {
        totalCount: statsRow?.total_count || 0,
        totalTdsPaise: statsRow?.total_tds_paise || 0,
        activeWithheldTdsPaise: statsRow?.active_withheld_tds_paise || 0,
        outstandingTdsPaise: statsRow?.outstanding_tds_paise || 0,
        settledTdsPaise: statsRow?.settled_tds_paise || 0,
        countPending: statsRow?.count_pending || 0,
        countReflected: statsRow?.count_reflected || 0,
        countSettled: statsRow?.count_settled || 0,
        totalTdsCreditPaise: creditStats?.total_tds_credit_paise || 0,
        totalCreditsCount: creditStats?.total_credits_count || 0,
      },
    });
  } catch (error) {
    console.error('Error fetching TDS records:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * POST /api/tds/record - Record a TDS payment/deduction for an invoice
 * Supports partial TDS, excess TDS credit, and applying existing TDS credit
 */
export const recordTds = async (req, res) => {
  try {
    const {
      invoice_id,
      customer_id,
      owner_id,
      tds_date,
      tds_amount_paise,
      use_credit = false,
      notes,
    } = req.body;

    if (!customer_id || !owner_id) {
      return res.status(400).json({ success: false, message: 'Customer and Owner are required' });
    }

    let invoice = null;
    if (invoice_id) {
      invoice = await get('SELECT * FROM invoices WHERE id = ?', [invoice_id]);
      if (!invoice) {
        return res.status(404).json({ success: false, message: 'Invoice not found' });
      }
    }

    const invTdsRequired = invoice ? (invoice.tds_amount_paise || 0) : 0;
    const enteredCashTds = Math.max(0, parseInt(tds_amount_paise || 0, 10));

    // Handle TDS credit consumption if use_credit is checked
    let creditAppliedPaise = 0;
    let priorCreditPaise = 0;
    let creditBalanceAfterPaise = 0;
    if (use_credit) {
      const availableCredits = await all(
        'SELECT * FROM tds_credits WHERE customer_id = ? AND owner_id = ? AND balance_amount_paise > 0 ORDER BY id ASC',
        [customer_id, owner_id]
      );
      priorCreditPaise = availableCredits.reduce((s, c) => s + (c.balance_amount_paise || 0), 0);
      let remainingToCover = invTdsRequired > 0 ? invTdsRequired : priorCreditPaise;
      let creditNeeded = Math.min(priorCreditPaise, remainingToCover);

      for (const cred of availableCredits) {
        if (creditNeeded <= 0) break;
        const take = Math.min(cred.balance_amount_paise, creditNeeded);
        await run(
          'UPDATE tds_credits SET used_amount_paise = used_amount_paise + ?, balance_amount_paise = balance_amount_paise - ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
          [take, take, cred.id]
        );
        creditAppliedPaise += take;
        creditNeeded -= take;
      }
      creditBalanceAfterPaise = Math.max(0, priorCreditPaise - creditAppliedPaise);
    }

    const totalTdsProvided = enteredCashTds + creditAppliedPaise;
    if (totalTdsProvided <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Total TDS deposited or credit applied must be greater than zero',
      });
    }

    // Calculate applied vs excess
    let appliedToInvoice = totalTdsProvided;
    let excessTds = 0;
    if (invoice) {
      appliedToInvoice = Math.min(invTdsRequired, totalTdsProvided);
      excessTds = Math.max(0, totalTdsProvided - invTdsRequired);
    }

    const effectiveDate = tds_date || new Date().toISOString().split('T')[0];
    const isPureCredit = enteredCashTds === 0 && creditAppliedPaise > 0;

    // Payment mode description
    const mode = isPureCredit
      ? 'Credit'
      : enteredCashTds > 0 && creditAppliedPaise > 0
      ? 'TDS Deduction + Credit'
      : 'TDS Deduction';

    // Sequential number: CR-001[Suffix] for pure credit settlement (matching receipts), or 001 for deduction
    let tdsNumber;
    if (isPureCredit) {
      const ownerRow = await get('SELECT id, invoice_suffix FROM owners WHERE id = ?', [owner_id]);
      const suffix = ownerRow?.invoice_suffix || '';
      const lastCredit = await get(
        `SELECT tds_number FROM tds_records 
         WHERE owner_id = ? AND (tds_number LIKE 'CR-%' OR tds_number LIKE 'TDSC-%' OR payment_mode = 'Credit')
         ORDER BY id DESC LIMIT 1`,
        [owner_id]
      );
      if (!lastCredit || !lastCredit.tds_number) {
        tdsNumber = `CR-001${suffix}`;
      } else {
        const match = lastCredit.tds_number.match(/(?:CR|TDSC)-(\d+)/i);
        if (match) {
          const nextNum = parseInt(match[1], 10) + 1;
          tdsNumber = `CR-${String(nextNum).padStart(3, '0')}${suffix}`;
        } else {
          tdsNumber = `CR-001${suffix}`;
        }
      }
    } else {
      tdsNumber = await generateNextTdsNumber();
    }

    if (req.body.tds_number && req.body.tds_number.trim()) {
      const customNum = req.body.tds_number.trim();
      const dup = await get('SELECT id FROM tds_records WHERE tds_number = ?', [customNum]);
      if (dup) {
        return res.status(400).json({ success: false, message: `TDS number "${customNum}" already exists` });
      }
      tdsNumber = customNum;
    }

    // Insert TDS Record (Starts at Stage 1: pending)
    const insertResult = await run(
      `INSERT INTO tds_records (
        invoice_id, customer_id, owner_id, tds_number, tds_amount_paise,
        applied_amount_paise, excess_amount_paise, credit_used_paise,
        outstanding_amount_paise, status, tds_date, notes, payment_mode,
        prior_credit_paise, credit_balance_after_paise
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?)`,
      [
        invoice ? invoice.id : null,
        customer_id,
        owner_id,
        tdsNumber,
        totalTdsProvided,
        appliedToInvoice,
        excessTds,
        creditAppliedPaise,
        appliedToInvoice, // Withheld waiting for Form 16A certificate
        effectiveDate,
        notes || null,
        mode,
        priorCreditPaise,
        creditBalanceAfterPaise,
      ]
    );

    const newTdsId = insertResult.lastID;

    // If excess TDS, record in tds_credits for future invoices of this tenant & owner
    if (excessTds > 0) {
      const lastCredit = await get('SELECT credit_number FROM tds_credits ORDER BY id DESC LIMIT 1');
      let nextCredNum = 'TDSC-001';
      if (lastCredit?.credit_number) {
        const m = lastCredit.credit_number.match(/(\d+)/);
        if (m) nextCredNum = `TDSC-${String(parseInt(m[1], 10) + 1).padStart(3, '0')}`;
      }

      await run(
        `INSERT INTO tds_credits (
          credit_number, customer_id, owner_id, tds_record_id, invoice_id,
          credit_amount_paise, used_amount_paise, balance_amount_paise, source_type, notes
        ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 'excess_tds', ?)`,
        [
          nextCredNum,
          customer_id,
          owner_id,
          newTdsId,
          invoice ? invoice.id : null,
          excessTds,
          excessTds,
          `Excess TDS deduction on TDS #${tdsNumber}${invoice ? ` against Invoice #${invoice.invoice_number}` : ''}`,
        ]
      );
    }

    // Update invoice if linked (TDS is deducted, remains pending in Stage 1)
    if (invoice) {
      await syncInvoicePaymentState(invoice.id);
    }

    const created = await get('SELECT * FROM tds_records WHERE id = ?', [newTdsId]);

    res.status(201).json({
      success: true,
      data: created,
      message: `TDS Record #${tdsNumber} recorded in Stage 1: Pending.${excessTds > 0 ? ` Surplus ₹${(excessTds / 100).toFixed(2)} recorded as TDS credit.` : ''}`,
    });
  } catch (error) {
    console.error('Error recording TDS:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * GET /api/tds/credits - Get all TDS credit records with tenant, co-owner & usage history
 */
export const getAllCredits = async (req, res) => {
  try {
    const { customer_id, owner_id, page, limit } = req.query;
    let sql = `
      SELECT tc.*,
        c.company_name as customer_name,
        o.name as owner_name,
        o.invoice_suffix as owner_suffix,
        i.invoice_number,
        tr.tds_number,
        tr.tds_date
      FROM tds_credits tc
      JOIN customers c ON tc.customer_id = c.id
      JOIN owners o ON tc.owner_id = o.id
      LEFT JOIN invoices i ON tc.invoice_id = i.id
      LEFT JOIN tds_records tr ON tc.tds_record_id = tr.id
      WHERE 1=1
    `;
    const params = [];
    if (customer_id) {
      sql += ' AND tc.customer_id = ?';
      params.push(customer_id);
    }
    if (owner_id) {
      sql += ' AND tc.owner_id = ?';
      params.push(owner_id);
    }
    sql += ' ORDER BY tc.id DESC';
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
 * GET /api/tds/credits/customer/:customerId - Get available TDS credits for a customer + owner
 */
export const getCustomerCredits = async (req, res) => {
  try {
    const { customerId } = req.params;
    const { owner_id } = req.query;
    let sql = `
      SELECT tc.*, o.name as owner_name, o.invoice_suffix as owner_suffix, i.invoice_number, tr.tds_number
      FROM tds_credits tc
      JOIN owners o ON tc.owner_id = o.id
      LEFT JOIN invoices i ON tc.invoice_id = i.id
      LEFT JOIN tds_records tr ON tc.tds_record_id = tr.id
      WHERE tc.customer_id = ? AND tc.balance_amount_paise > 0
    `;
    const params = [customerId];
    if (owner_id) {
      sql += ' AND tc.owner_id = ?';
      params.push(owner_id);
    }
    sql += ' ORDER BY tc.id DESC';
    const credits = await all(sql, params);
    const totalCreditPaise = credits.reduce((sum, c) => sum + (c.balance_amount_paise || 0), 0);
    res.json({ success: true, data: credits, totalCreditPaise });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/**
 * PUT /api/tds/:id/certificate - Record Certificate Number
 * Immediately transitions status to 'certificate_received' (Stage 3: Settled/Refunded)
 * Drops outstanding TDS to 0 and, if Rent is already paid, updates invoice to 'paid'
 */
export const updateCertificate = async (req, res) => {
  try {
    const { id } = req.params;
    const { certificate_number, certificate_received_at, notes, remove } = req.body;

    const existing = await get('SELECT * FROM tds_records WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'TDS record not found' });
    }

    const isRemoving = remove || !certificate_number || !certificate_number.trim();

    if (isRemoving) {
      // User is removing certificate number -> Remove refund date and revert to Stage 2: Reflected
      const restoredOutstanding = existing.applied_amount_paise || existing.tds_amount_paise || 0;

      await run(
        `UPDATE tds_records SET 
          certificate_number = NULL,
          certificate_received_at = NULL,
          outstanding_amount_paise = ?,
          status = 'reflected',
          notes = COALESCE(?, notes),
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?`,
        [restoredOutstanding, notes || null, id]
      );

      // If linked to an invoice, revert invoice's TDS columns and recalculate status
      if (existing.invoice_id) {
        const inv = await get('SELECT * FROM invoices WHERE id = ?', [existing.invoice_id]);
        if (inv) {
          const newRefunded = Math.max(0, (inv.tds_refunded_paise || 0) - existing.tds_amount_paise);
          const newTdsOutstanding = (inv.tds_outstanding_paise || 0) + (existing.applied_amount_paise || existing.tds_amount_paise);

          // Since certificate is removed, invoice can NO LONGER be fully 'paid'
          let invStatus = 'pending';
          if ((inv.paid_amount_paise || 0) > 0 || newRefunded > 0) {
            invStatus = 'partial';
          }

          await run(
            `UPDATE invoices SET 
              tds_refunded_paise = ?,
              tds_outstanding_paise = ?,
              status = ?,
              updated_at = CURRENT_TIMESTAMP
            WHERE id = ?`,
            [newRefunded, newTdsOutstanding, invStatus, inv.id]
          );
        }
      }

      const updated = await get('SELECT * FROM tds_records WHERE id = ?', [id]);
      return res.json({
        success: true,
        data: updated,
        message: 'Certificate removed. Refund date cleared and reverted to Stage 2: Reflected.',
      });
    }

    const trimmedCert = certificate_number.trim();
    const certDate = certificate_received_at
      ? certificate_received_at.split('T')[0]
      : new Date().toISOString().split('T')[0];

    // Update TDS Record: Drop outstanding TDS to 0, status -> certificate_received, save certDate
    await run(
      `UPDATE tds_records SET 
        certificate_number = ?,
        outstanding_amount_paise = 0,
        status = 'certificate_received',
        certificate_received_at = ?,
        notes = COALESCE(?, notes),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`,
      [trimmedCert, certDate, notes || null, id]
    );

    // If linked to an invoice, also update invoice's TDS columns and recalculate status
    if (existing.invoice_id) {
      const inv = await get('SELECT * FROM invoices WHERE id = ?', [existing.invoice_id]);
      if (inv) {
        const refundIncrement = existing.status === 'certificate_received' ? 0 : existing.tds_amount_paise;
        const newRefunded = (inv.tds_refunded_paise || 0) + refundIncrement;

        await run(
          `UPDATE invoices SET 
            tds_refunded_paise = ?,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = ?`,
          [newRefunded, existing.invoice_id]
        );
        await syncInvoicePaymentState(existing.invoice_id);
      }
    }

    const updated = await get('SELECT * FROM tds_records WHERE id = ?', [id]);

    res.json({
      success: true,
      data: updated,
      message: `Certificate Number ${trimmedCert} recorded on ${certDate}. TDS marked as Refunded / Settled (Outstanding TDS ₹0).`,
    });
  } catch (error) {
    console.error('Error recording TDS certificate:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * PUT /api/tds/:id/status - Update TDS Lifecycle Status (pending <-> reflected)
 */
export const updateStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const allowed = ['pending', 'reflected'];
    if (!allowed.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status. Status must be "pending" or "reflected".',
      });
    }

    const existing = await get('SELECT * FROM tds_records WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'TDS record not found' });
    }

    if (existing.status === 'certificate_received') {
      return res.status(400).json({
        success: false,
        message: 'Certificate has already been received for this record. Delete/clear certificate first to change status.',
      });
    }

    await run('UPDATE tds_records SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [status, id]);
    const updated = await get('SELECT * FROM tds_records WHERE id = ?', [id]);

    const label = status === 'reflected' ? 'Reflected in IT Portal' : 'Pending';
    res.json({
      success: true,
      data: updated,
      message: `TDS status updated to ${label}`,
    });
  } catch (error) {
    console.error('Error updating TDS status:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * PUT /api/tds/:id - Update TDS record details (date, amount, notes, certificate)
 */
export const updateTds = async (req, res) => {
  try {
    const { id } = req.params;
    const { tds_date, tds_amount_paise, notes, certificate_number, certificate_received_at, status } = req.body;

    const existing = await get('SELECT * FROM tds_records WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'TDS record not found' });
    }

    let newTdsNumber = existing.tds_number;
    if (req.body.tds_number && req.body.tds_number.trim() && req.body.tds_number.trim() !== existing.tds_number) {
      const cleanTdsNum = req.body.tds_number.trim();
      const dup = await get('SELECT id FROM tds_records WHERE tds_number = ? AND id != ?', [cleanTdsNum, id]);
      if (dup) {
        return res.status(400).json({ success: false, message: `TDS number "${cleanTdsNum}" already exists` });
      }
      newTdsNumber = cleanTdsNum;
    }

    const newDate = tds_date || existing.tds_date || existing.payment_date;
    const newNotes = notes !== undefined ? (notes ? notes.trim() : null) : existing.notes;
    let newCert = certificate_number !== undefined ? (certificate_number ? certificate_number.trim() : null) : existing.certificate_number;
    let newStatus = status || existing.status;
    let certReceivedDate = null;

    // If certificate number is provided, set status = certificate_received and set refund date
    // If certificate number is cleared/removed, set status = reflected and refund date = null
    if (newCert) {
      newStatus = 'certificate_received';
      certReceivedDate = certificate_received_at
        ? certificate_received_at.split('T')[0]
        : (existing.certificate_received_at ? existing.certificate_received_at.split(' ')[0] : new Date().toISOString().split('T')[0]);
    } else {
      newStatus = 'reflected';
      certReceivedDate = null;
      newCert = null;
    }

    let newTdsAmount = tds_amount_paise !== undefined ? parseInt(tds_amount_paise, 10) : existing.tds_amount_paise;
    if (isNaN(newTdsAmount) || newTdsAmount < 0) {
      newTdsAmount = existing.tds_amount_paise;
    }

    // Handle credit used adjustments
    const oldCreditUsed = existing.credit_used_paise || (existing.payment_mode === 'TDS Credit' ? existing.tds_amount_paise : 0);
    let newCreditUsed = oldCreditUsed;
    if (req.body.credit_used_paise !== undefined) {
      newCreditUsed = Math.max(0, parseInt(req.body.credit_used_paise, 10) || 0);
    } else if (existing.payment_mode === 'TDS Credit' && tds_amount_paise !== undefined) {
      newCreditUsed = newTdsAmount;
    }

    if (newCreditUsed < oldCreditUsed) {
      // User entered a LESS credit amount -> Return balance to customer & owner's tds_credits
      const restoreDiff = oldCreditUsed - newCreditUsed;
      const usedCredits = await all(
        'SELECT * FROM tds_credits WHERE customer_id = ? AND owner_id = ? AND used_amount_paise > 0 ORDER BY id DESC',
        [existing.customer_id, existing.owner_id]
      );
      let remRestore = restoreDiff;
      for (const cr of usedCredits) {
        if (remRestore <= 0) break;
        const restore = Math.min(cr.used_amount_paise, remRestore);
        await run(
          'UPDATE tds_credits SET used_amount_paise = used_amount_paise - ?, balance_amount_paise = balance_amount_paise + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
          [restore, restore, cr.id]
        );
        remRestore -= restore;
      }
      if (remRestore > 0) {
        const lastCredit = await get('SELECT credit_number FROM tds_credits ORDER BY id DESC LIMIT 1');
        let nextCredNum = 'TDSC-001';
        if (lastCredit?.credit_number) {
          const m = lastCredit.credit_number.match(/(\d+)/);
          if (m) nextCredNum = `TDSC-${String(parseInt(m[1], 10) + 1).padStart(3, '0')}`;
        }
        await run(
          `INSERT INTO tds_credits (
            credit_number, customer_id, owner_id, tds_record_id, invoice_id,
            credit_amount_paise, used_amount_paise, balance_amount_paise, source_type, notes
          ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 'credit_adjustment', ?)`,
          [
            nextCredNum,
            existing.customer_id,
            existing.owner_id,
            existing.id,
            existing.invoice_id || null,
            remRestore,
            remRestore,
            `Credit balance returned from editing TDS #${existing.tds_number}`,
          ]
        );
      }
    } else if (newCreditUsed > oldCreditUsed) {
      // User increased credit used -> Deduct difference from available tds_credits
      const additionalCredit = newCreditUsed - oldCreditUsed;
      const availRow = await get(
        'SELECT COALESCE(SUM(balance_amount_paise), 0) as total FROM tds_credits WHERE customer_id = ? AND owner_id = ? AND balance_amount_paise > 0',
        [existing.customer_id, existing.owner_id]
      );
      const avail = availRow?.total || 0;
      if (avail < additionalCredit) {
        return res.status(400).json({
          success: false,
          message: `Insufficient customer TDS credit balance. Available: ₹${(avail / 100).toFixed(2)}, Requested additional: ₹${(additionalCredit / 100).toFixed(2)}`,
        });
      }
      const availCredits = await all(
        'SELECT * FROM tds_credits WHERE customer_id = ? AND owner_id = ? AND balance_amount_paise > 0 ORDER BY id ASC',
        [existing.customer_id, existing.owner_id]
      );
      let remUse = additionalCredit;
      for (const cr of availCredits) {
        if (remUse <= 0) break;
        const use = Math.min(cr.balance_amount_paise, remUse);
        await run(
          'UPDATE tds_credits SET used_amount_paise = used_amount_paise + ?, balance_amount_paise = balance_amount_paise - ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
          [use, use, cr.id]
        );
        remUse -= use;
      }
    }

    // Calculate changes if invoice is linked
    let newApplied = newTdsAmount;
    let newExcess = 0;
    if (existing.invoice_id) {
      const inv = await get('SELECT * FROM invoices WHERE id = ?', [existing.invoice_id]);
      if (inv) {
        const invTotal = inv.total_amount_paise || 0;
        const invTdsRequired = inv.tds_amount_paise || Math.round(invTotal * 0.312);
        newApplied = Math.min(invTdsRequired, newTdsAmount);
        newExcess = Math.max(0, newTdsAmount - invTdsRequired);

        // If certificate status changed or amount changed
        let newRefunded = inv.tds_refunded_paise || 0;
        if (newStatus === 'certificate_received') {
          if (existing.status === 'certificate_received') {
            newRefunded += (newTdsAmount - existing.tds_amount_paise);
          } else {
            newRefunded += newTdsAmount;
          }
        } else if (existing.status === 'certificate_received' && newStatus !== 'certificate_received') {
          newRefunded = Math.max(0, newRefunded - existing.tds_amount_paise);
        }

        await run(
          `UPDATE invoices SET
            tds_refunded_paise = ?,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = ?`,
          [Math.max(0, newRefunded), inv.id]
        );
        await syncInvoicePaymentState(inv.id);
      }
    }

    // Update or sync any excess credits generated by this TDS record
    const existingCredit = await get('SELECT * FROM tds_credits WHERE tds_record_id = ?', [id]);
    if (existingCredit) {
      if (newExcess === 0) {
        if (existingCredit.used_amount_paise === 0) {
          await run('DELETE FROM tds_credits WHERE id = ?', [existingCredit.id]);
        }
      } else {
        const newBalance = Math.max(0, newExcess - existingCredit.used_amount_paise);
        await run(
          `UPDATE tds_credits SET
            credit_amount_paise = ?,
            balance_amount_paise = ?,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = ?`,
          [newExcess, newBalance, existingCredit.id]
        );
      }
    } else if (newExcess > 0) {
      const lastCredit = await get('SELECT credit_number FROM tds_credits ORDER BY id DESC LIMIT 1');
      let nextCredNum = 'TDSC-001';
      if (lastCredit?.credit_number) {
        const m = lastCredit.credit_number.match(/(\d+)/);
        if (m) nextCredNum = `TDSC-${String(parseInt(m[1], 10) + 1).padStart(3, '0')}`;
      }
      await run(
        `INSERT INTO tds_credits (
          credit_number, customer_id, owner_id, tds_record_id, invoice_id,
          credit_amount_paise, used_amount_paise, balance_amount_paise, source_type, notes
        ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 'excess_tds', ?)`,
        [
          nextCredNum,
          existing.customer_id,
          existing.owner_id,
          existing.id,
          existing.invoice_id || null,
          newExcess,
          newExcess,
          `Excess TDS deduction on TDS #${existing.tds_number}`,
        ]
      );
    }

    const newOutstanding = newStatus === 'certificate_received' ? 0 : newApplied;

    await run(
      `UPDATE tds_records SET
        tds_number = ?,
        tds_date = ?,
        tds_amount_paise = ?,
        applied_amount_paise = ?,
        excess_amount_paise = ?,
        credit_used_paise = ?,
        outstanding_amount_paise = ?,
        status = ?,
        certificate_number = ?,
        certificate_received_at = ?,
        notes = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`,
      [
        newTdsNumber,
        newDate,
        newTdsAmount,
        newApplied,
        newExcess,
        newCreditUsed,
        newOutstanding,
        newStatus,
        newCert,
        certReceivedDate,
        newNotes,
        id,
      ]
    );

    const updated = await get('SELECT * FROM tds_records WHERE id = ?', [id]);
    res.json({
      success: true,
      data: updated,
      message: `TDS Record #${existing.tds_number} updated successfully`,
    });
  } catch (error) {
    console.error('Error updating TDS record:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * PUT /api/tds/credits/:id - Edit TDS Credit record (amount, notes)
 */
export const updateCredit = async (req, res) => {
  try {
    const { id } = req.params;
    const { credit_amount_paise, notes } = req.body;

    const credit = await get('SELECT * FROM tds_credits WHERE id = ?', [id]);
    if (!credit) {
      return res.status(404).json({ success: false, message: 'TDS credit record not found' });
    }

    let newCreditAmount = credit.credit_amount_paise;
    if (credit_amount_paise !== undefined) {
      newCreditAmount = Math.max(0, parseInt(credit_amount_paise, 10) || 0);
    }

    if (newCreditAmount < credit.used_amount_paise) {
      return res.status(400).json({
        success: false,
        message: `Credit amount cannot be less than already used amount (₹${(credit.used_amount_paise / 100).toFixed(2)})`,
      });
    }

    const newBalance = newCreditAmount - credit.used_amount_paise;
    const newNotes = notes !== undefined ? (notes ? notes.trim() : null) : credit.notes;

    await run(
      `UPDATE tds_credits SET
        credit_amount_paise = ?,
        balance_amount_paise = ?,
        notes = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`,
      [newCreditAmount, newBalance, newNotes, id]
    );

    const updated = await get('SELECT * FROM tds_credits WHERE id = ?', [id]);
    res.json({
      success: true,
      data: updated,
      message: `TDS Credit ${credit.credit_number} updated successfully`,
    });
  } catch (error) {
    console.error('Error updating TDS credit:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * DELETE /api/tds/:id - Delete TDS record and rollback invoice & credit balances
 */
export const deleteTds = async (req, res) => {
  try {
    const { id } = req.params;
    const tds = await get('SELECT * FROM tds_records WHERE id = ?', [id]);
    if (!tds) {
      return res.status(404).json({ success: false, message: 'TDS record not found' });
    }

    // 1. Rollback any applied TDS Credits used in this record
    if (tds.credit_used_paise > 0) {
      const usedCredits = await all(
        'SELECT * FROM tds_credits WHERE customer_id = ? AND owner_id = ? AND used_amount_paise > 0 ORDER BY id DESC',
        [tds.customer_id, tds.owner_id]
      );
      let remRestore = tds.credit_used_paise;
      for (const cr of usedCredits) {
        if (remRestore <= 0) break;
        const restore = Math.min(cr.used_amount_paise, remRestore);
        await run(
          `UPDATE tds_credits 
           SET used_amount_paise = used_amount_paise - ?,
               balance_amount_paise = balance_amount_paise + ?,
               updated_at = CURRENT_TIMESTAMP 
           WHERE id = ?`,
          [restore, restore, cr.id]
        );
        remRestore -= restore;
      }
    }

    // 2. Check and delete excess credit generated by this TDS record
    const generatedCredit = await get('SELECT * FROM tds_credits WHERE tds_record_id = ?', [id]);
    if (generatedCredit) {
      if (generatedCredit.used_amount_paise > 0) {
        return res.status(400).json({
          success: false,
          message: `Cannot delete TDS #${tds.tds_number} because its excess credit (${generatedCredit.credit_number}) has already been used on another invoice.`,
        });
      }
      await run('DELETE FROM tds_credits WHERE id = ?', [generatedCredit.id]);
    }

    // 3. Rollback linked invoice refunded amount if certificate was received
    if (tds.invoice_id && tds.status === 'certificate_received') {
      await run(
        `UPDATE invoices SET
          tds_refunded_paise = MAX(0, COALESCE(tds_refunded_paise, 0) - ?),
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?`,
        [tds.tds_amount_paise || 0, tds.invoice_id]
      );
    }

    // 4. Delete the TDS record
    await run('DELETE FROM tds_records WHERE id = ?', [id]);

    // 5. Synchronize invoice payment state
    if (tds.invoice_id) {
      await syncInvoicePaymentState(tds.invoice_id);
    }

    res.json({
      success: true,
      message: `TDS record #${tds.tds_number} deleted successfully`,
    });
  } catch (error) {
    console.error('Error deleting TDS record:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * DELETE /api/tds/credits/:id - Delete a TDS Credit record if unused
 */
export const deleteCredit = async (req, res) => {
  try {
    const { id } = req.params;
    const credit = await get('SELECT * FROM tds_credits WHERE id = ?', [id]);
    if (!credit) {
      return res.status(404).json({ success: false, message: 'TDS credit record not found' });
    }
    if (credit.used_amount_paise > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete credit ${credit.credit_number} because it has already been partially or fully used.`,
      });
    }
    await run('DELETE FROM tds_credits WHERE id = ?', [id]);
    res.json({ success: true, message: `TDS Credit ${credit.credit_number} deleted successfully` });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

