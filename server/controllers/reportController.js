import { all, get } from '../database/db.js';

/**
 * GET /api/reports/financial - Comprehensive financial breakdown report
 * Filters: owner_id, bank_account, billing_month, customer_id, date_from, date_to
 */
export const getFinancialReport = async (req, res) => {
  try {
    const { owner_id, customer_id, billing_month, date_from, date_to, from_date, to_date } = req.query;
    const effectiveFrom = date_from || from_date;
    const effectiveTo = date_to || to_date;

    let invoiceQuery = `
      SELECT 
        i.id as invoice_id,
        i.invoice_number,
        i.invoice_date,
        i.due_date,
        i.billing_month,
        i.total_amount_paise,
        i.paid_amount_paise,
        i.outstanding_amount_paise,
        i.tds_amount_paise,
        i.tds_refunded_paise,
        i.tds_outstanding_paise,
        i.status as payment_status,
        c.id as customer_id,
        c.company_name as customer_name,
        o.id as owner_id,
        o.name as owner_name,
        o.invoice_suffix as owner_suffix,
        o.bank_details as owner_bank_details,
        t.tds_stage,
        t.certificate_number,
        t.tds_number,
        CASE 
          WHEN (t.tds_stage = 'certificate_received' OR t.outstanding_amount_paise = 0) 
          THEN COALESCE(t.tds_amount_paise, i.tds_amount_paise, 0) 
          ELSE COALESCE(i.tds_refunded_paise, 0) 
        END as tds_received_paise
      FROM invoices i
      JOIN customers c ON i.customer_id = c.id
      JOIN owners o ON i.owner_id = o.id
      LEFT JOIN (
        SELECT 
          invoice_id, 
          status as tds_stage, 
          certificate_number, 
          tds_number, 
          tds_amount_paise, 
          outstanding_amount_paise 
        FROM tds_records 
        WHERE invoice_id IS NOT NULL 
        GROUP BY invoice_id
      ) t ON t.invoice_id = i.id
      WHERE 1=1
    `;
    const params = [];

    if (owner_id) {
      invoiceQuery += ` AND i.owner_id = ?`;
      params.push(owner_id);
    }
    if (customer_id) {
      invoiceQuery += ` AND i.customer_id = ?`;
      params.push(customer_id);
    }
    if (billing_month) {
      invoiceQuery += ` AND i.billing_month = ?`;
      params.push(billing_month);
    }
    if (effectiveFrom) {
      invoiceQuery += ` AND i.invoice_date >= ?`;
      params.push(effectiveFrom);
    }
    if (effectiveTo) {
      invoiceQuery += ` AND i.invoice_date <= ?`;
      params.push(effectiveTo);
    }

    invoiceQuery += ` ORDER BY i.id DESC`;

    const invoices = await all(invoiceQuery, params);

    // Fetch matching receipts
    let receiptQuery = `
      SELECT 
        pr.*,
        c.company_name as customer_name,
        o.name as owner_name,
        o.invoice_suffix as owner_suffix,
        o.bank_details as owner_bank_details,
        i.invoice_number,
        i.billing_month,
        t.tds_number,
        t.certificate_number,
        t.status as tds_status
      FROM payments_receipts pr
      JOIN customers c ON pr.customer_id = c.id
      JOIN owners o ON pr.owner_id = o.id
      LEFT JOIN invoices i ON pr.invoice_id = i.id
      LEFT JOIN tds_records t ON t.receipt_id = pr.id
      WHERE 1=1
    `;
    const receiptParams = [];
    if (owner_id) {
      receiptQuery += ` AND pr.owner_id = ?`;
      receiptParams.push(owner_id);
    }
    if (customer_id) {
      receiptQuery += ` AND pr.customer_id = ?`;
      receiptParams.push(customer_id);
    }
    if (billing_month) {
      receiptQuery += ` AND i.billing_month = ?`;
      receiptParams.push(billing_month);
    }
    if (effectiveFrom) {
      receiptQuery += ` AND pr.payment_date >= ?`;
      receiptParams.push(effectiveFrom);
    }
    if (effectiveTo) {
      receiptQuery += ` AND pr.payment_date <= ?`;
      receiptParams.push(effectiveTo);
    }
    receiptQuery += ` ORDER BY pr.id ASC`;

    const receipts = await all(receiptQuery, receiptParams);

    // Fetch all TDS records matching filters
    let tdsQuery = `
      SELECT 
        t.*,
        c.company_name as customer_name,
        o.name as owner_name,
        o.invoice_suffix as owner_suffix,
        o.bank_details as owner_bank_details,
        pr.receipt_number,
        pr.payment_date as receipt_payment_date,
        i.invoice_number,
        i.invoice_date,
        i.billing_month
      FROM tds_records t
      JOIN customers c ON t.customer_id = c.id
      JOIN owners o ON t.owner_id = o.id
      LEFT JOIN payments_receipts pr ON t.receipt_id = pr.id
      LEFT JOIN invoices i ON COALESCE(t.invoice_id, pr.invoice_id) = i.id
      WHERE 1=1
    `;
    const tdsParams = [];
    if (owner_id) {
      tdsQuery += ` AND t.owner_id = ?`;
      tdsParams.push(owner_id);
    }
    if (customer_id) {
      tdsQuery += ` AND t.customer_id = ?`;
      tdsParams.push(customer_id);
    }
    if (billing_month) {
      tdsQuery += ` AND i.billing_month = ?`;
      tdsParams.push(billing_month);
    }
    if (effectiveFrom) {
      tdsQuery += ` AND COALESCE(t.tds_date, pr.payment_date, t.created_at) >= ?`;
      tdsParams.push(effectiveFrom);
    }
    if (effectiveTo) {
      tdsQuery += ` AND COALESCE(t.tds_date, pr.payment_date, t.created_at) <= ?`;
      tdsParams.push(effectiveTo);
    }
    tdsQuery += ` ORDER BY t.id ASC`;

    const tdsRecords = await all(tdsQuery, tdsParams);

    // Fetch Stage 3 TDS Refunded records
    let tdsRefundedQuery = `
      SELECT 
        t.*,
        c.company_name as customer_name,
        o.name as owner_name,
        o.invoice_suffix as owner_suffix,
        o.bank_details as owner_bank_details,
        pr.receipt_number,
        pr.payment_date,
        i.invoice_number,
        i.invoice_date,
        i.billing_month
      FROM tds_records t
      JOIN customers c ON t.customer_id = c.id
      JOIN owners o ON t.owner_id = o.id
      LEFT JOIN payments_receipts pr ON t.receipt_id = pr.id
      LEFT JOIN invoices i ON COALESCE(t.invoice_id, pr.invoice_id) = i.id
      WHERE (t.status = 'certificate_received' OR t.outstanding_amount_paise = 0)
    `;
    const tdsRefundedParams = [];
    if (owner_id) {
      tdsRefundedQuery += ` AND t.owner_id = ?`;
      tdsRefundedParams.push(owner_id);
    }
    if (customer_id) {
      tdsRefundedQuery += ` AND t.customer_id = ?`;
      tdsRefundedParams.push(customer_id);
    }
    if (effectiveFrom) {
      tdsRefundedQuery += ` AND (pr.payment_date >= ? OR t.created_at >= ?)`;
      tdsRefundedParams.push(effectiveFrom, effectiveFrom);
    }
    if (effectiveTo) {
      tdsRefundedQuery += ` AND (pr.payment_date <= ? OR t.created_at <= ?)`;
      tdsRefundedParams.push(effectiveTo, effectiveTo);
    }
    tdsRefundedQuery += ` ORDER BY t.id DESC`;

    const tdsRefundedRecords = await all(tdsRefundedQuery, tdsRefundedParams);

    // Compute exact accounting figures per invoice:
    // Rent: rent_amount (net rent), rent_paid, rent_balance
    // TDS: tds_amount, tds_refunded (received), tds_withheld
    // Outstanding Due: (rent balance + tds withheld)
    // Status: if both cleared paid, else partial, else pending
    for (const inv of invoices) {
      const total = inv.total_amount_paise || 0;
      const invoiceTds = inv.tds_amount_paise || 0;
      const netRent = Math.max(0, total - invoiceTds);

      // Rent Paid: cash or credit received towards rent (capped to netRent)
      const rentPaid = Math.min(netRent, inv.paid_amount_paise || 0);

      // Rent Balance: unpaid net rent (if paid, 0)
      const rentBalance = Math.max(0, netRent - rentPaid);

      // TDS Refunded / Received: Stage 3 Form 16A received
      const isTdsReceived = (inv.tds_stage === 'certificate_received' || inv.tds_outstanding_paise === 0);
      const tdsReceived = isTdsReceived ? invoiceTds : (inv.tds_refunded_paise || 0);

      // TDS Withheld: only the portion still withheld awaiting certificate.
      // When TDS received has an amount, withheld drops to 0!
      const tdsWithheld = Math.max(0, invoiceTds - tdsReceived);

      // Total Outstanding Due (rent balance + tds withheld)
      const outstandingDue = rentBalance + tdsWithheld;

      // Status: if both cleared (rentBalance === 0 && tdsWithheld === 0) => paid
      // If either has partial payment/refund => partial
      // Otherwise => pending
      let status = 'pending';
      if (rentBalance === 0 && tdsWithheld === 0) {
        status = 'paid';
      } else if (rentPaid > 0 || tdsReceived > 0) {
        status = 'partial';
      }

      inv.rent_amount_paise = netRent;
      inv.rent_paid_paise = rentPaid;
      inv.rent_balance_paise = rentBalance;
      inv.tds_received_paise = tdsReceived;
      inv.tds_refunded_paise = tdsReceived;
      inv.tds_withheld_paise = tdsWithheld;
      inv.computed_outstanding_paise = outstandingDue;
      inv.reconciled_status = status;
      inv.payment_status = status;
    }

    // Aggregations
    const totalInvoicedPaise = invoices.reduce((sum, inv) => sum + (inv.total_amount_paise || 0), 0);
    const totalRentAmountPaise = invoices.reduce((sum, inv) => sum + (inv.rent_amount_paise || 0), 0);
    const totalPaidPaise = invoices.reduce((sum, inv) => sum + (inv.rent_paid_paise || 0), 0);
    const totalRentBalancePaise = invoices.reduce((sum, inv) => sum + (inv.rent_balance_paise || 0), 0);
    const totalNetReceivedPaise = receipts.reduce((sum, r) => sum + (r.amount_received_paise || 0), 0);
    const totalTdsPaise = invoices.reduce((sum, inv) => sum + (inv.tds_withheld_paise || 0), 0);
    const totalTdsAmountPaise = invoices.reduce((sum, inv) => sum + (inv.tds_amount_paise || 0), 0);
    const totalTdsRefundedPaise = invoices.reduce((sum, inv) => sum + (inv.tds_refunded_paise || 0), 0);
    const totalRentOutstandingPaise = invoices.reduce((sum, inv) => sum + (inv.computed_outstanding_paise || 0), 0);

    // Group by Owner for distribution overview
    const ownerBreakdown = {};
    for (const inv of invoices) {
      if (!ownerBreakdown[inv.owner_id]) {
        ownerBreakdown[inv.owner_id] = {
          owner_id: inv.owner_id,
          owner_name: inv.owner_name,
          invoice_suffix: inv.owner_suffix,
          bank_details: inv.owner_bank_details,
          invoiced_paise: 0,
          rent_amount_paise: 0,
          paid_paise: 0,
          rent_balance_paise: 0,
          tds_amount_paise: 0,
          tds_paise: 0,
          tds_refunded_paise: 0,
          outstanding_paise: 0,
        };
      }
      ownerBreakdown[inv.owner_id].invoiced_paise += inv.total_amount_paise || 0;
      ownerBreakdown[inv.owner_id].rent_amount_paise += inv.rent_amount_paise || 0;
      ownerBreakdown[inv.owner_id].paid_paise += inv.rent_paid_paise || 0;
      ownerBreakdown[inv.owner_id].rent_balance_paise += inv.rent_balance_paise || 0;
      ownerBreakdown[inv.owner_id].tds_amount_paise += inv.tds_amount_paise || 0;
      ownerBreakdown[inv.owner_id].tds_paise += inv.tds_withheld_paise || 0;
      ownerBreakdown[inv.owner_id].tds_refunded_paise += inv.tds_refunded_paise || 0;
      ownerBreakdown[inv.owner_id].outstanding_paise += inv.computed_outstanding_paise || 0;
    }

    res.json({
      success: true,
      data: {
        invoices,
        receipts,
        tdsRecords,
        tdsRefundedRecords,
        ownerBreakdown: Object.values(ownerBreakdown),
        summary: {
          totalInvoicedPaise,
          totalRentAmountPaise,
          totalPaidPaise,
          totalRentBalancePaise,
          totalRentOutstandingPaise,
          totalNetReceivedPaise,
          totalTdsPaise,
          totalTdsAmountPaise,
          totalTdsRefundedPaise,
        },
      },
    });
  } catch (error) {
    console.error('Error generating financial report:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};
