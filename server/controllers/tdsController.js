import { all, get, run } from '../database/db.js';

/**
 * GET /api/tds - List all TDS records with filters & summary stats (Latest first)
 */
export const getAll = async (req, res) => {
  try {
    const { status, customer_id, owner_id, search } = req.query;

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
        pr.payment_date,
        pr.payment_mode,
        pr.description,
        pr.total_settlement_paise,
        pr.amount_received_paise,
        COALESCE(t.invoice_id, pr.invoice_id) as invoice_id,
        i.invoice_number,
        i.billing_month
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

    res.json({
      success: true,
      data: records,
      stats: {
        totalCount: statsRow?.total_count || 0,
        totalTdsPaise: statsRow?.total_tds_paise || 0,
        activeWithheldTdsPaise: statsRow?.active_withheld_tds_paise || 0,
        outstandingTdsPaise: statsRow?.outstanding_tds_paise || 0,
        settledTdsPaise: statsRow?.settled_tds_paise || 0,
        countPending: statsRow?.count_pending || 0,
        countReflected: statsRow?.count_reflected || 0,
        countSettled: statsRow?.count_settled || 0,
      },
    });
  } catch (error) {
    console.error('Error fetching TDS records:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * PUT /api/tds/:id/certificate - Record  Certificate Number
 * Immediately transitions status to 'certificate_received' and drops outstanding TDS to 0
 */
export const updateCertificate = async (req, res) => {
  try {
    const { id } = req.params;
    const { certificate_number, notes } = req.body;

    if (!certificate_number || !certificate_number.trim()) {
      return res.status(400).json({
        success: false,
        message: ' Certificate Number is required to complete this stage',
      });
    }

    const trimmedCert = certificate_number.trim();
    const existing = await get('SELECT * FROM tds_records WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'TDS record not found' });
    }

    // Update TDS Record: Drop outstanding TDS to 0, status -> certificate_received
    await run(
      `UPDATE tds_records SET 
        certificate_number = ?,
        outstanding_amount_paise = 0,
        status = 'certificate_received',
        certificate_received_at = CURRENT_TIMESTAMP,
        notes = COALESCE(?, notes),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`,
      [trimmedCert, notes || null, id]
    );

    // If linked to an invoice, also update invoice's TDS columns
    if (existing.invoice_id) {
      await run(
        `UPDATE invoices SET 
          tds_refunded_paise = COALESCE(tds_refunded_paise, 0) + ?,
          tds_outstanding_paise = MAX(0, COALESCE(tds_outstanding_paise, 0) - ?),
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?`,
        [existing.tds_amount_paise, existing.tds_amount_paise, existing.invoice_id]
      );
    }

    const updated = await get('SELECT * FROM tds_records WHERE id = ?', [id]);

    res.json({
      success: true,
      data: updated,
      message: `Certificate Number ${trimmedCert} recorded. Outstanding TDS is now ₹0.`,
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
