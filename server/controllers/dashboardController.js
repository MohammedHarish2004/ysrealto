import { get, all } from '../database/db.js';

export const getDashboardStats = async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const currentMonth = today.substring(0, 7); // 'YYYY-MM'

    // 1. Total Owners
    const ownersResult = await get('SELECT COUNT(*) as count, SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) as active_count FROM owners');
    const totalOwners = ownersResult?.count || 0;
    const activeOwners = ownersResult?.active_count || 0;

    // 2. Total Customers
    const customersResult = await get('SELECT COUNT(*) as count, SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) as active_count FROM customers');
    const totalCustomers = customersResult?.count || 0;
    const activeCustomers = customersResult?.active_count || 0;

    // 3. Total Invoices This Month
    const thisMonthInvoicesResult = await get(
      'SELECT COUNT(*) as count, COALESCE(SUM(total_amount_paise), 0) as amount_paise FROM invoices WHERE billing_month = ?',
      [currentMonth]
    );
    const totalInvoicesThisMonth = thisMonthInvoicesResult?.count || 0;
    const thisMonthAmountPaise = thisMonthInvoicesResult?.amount_paise || 0;

    // 4. Total Invoices and Total Invoice Amount (all time)
    const allInvoicesResult = await get(
      'SELECT COUNT(*) as count, COALESCE(SUM(total_amount_paise), 0) as total_paise, COALESCE(SUM(paid_amount_paise), 0) as paid_paise, COALESCE(SUM(outstanding_amount_paise), 0) as outstanding_paise FROM invoices WHERE status != "cancelled"'
    );
    const totalInvoicesAll = allInvoicesResult?.count || 0;
    const totalInvoiceAmountPaise = allInvoicesResult?.total_paise || 0;

    // 5. Total Payments Received & Total TDS (from payments_receipts)
    const paymentsResult = await get(
      `SELECT 
        COUNT(*) as count, 
        COALESCE(SUM(amount_received_paise), 0) as received_paise,
        COALESCE(SUM(total_settlement_paise), 0) as settled_paise,
        COALESCE(SUM(tds_amount_paise), 0) as tds_paise 
       FROM payments_receipts`
    );
    const totalPaymentsReceivedPaise = paymentsResult?.received_paise || 0;

    // 6. Total Outstanding (Gross)
    const totalOutstandingPaise = allInvoicesResult?.outstanding_paise || 0;

    // 7. Total TDS & Outstanding TDS (from tds_records)
    const tdsStatsResult = await get(`
      SELECT 
        COALESCE(SUM(tds_amount_paise), 0) as total_tds_paise,
        COALESCE(SUM(outstanding_amount_paise), 0) as outstanding_tds_paise
      FROM tds_records
    `);
    const totalTdsPaise = tdsStatsResult?.total_tds_paise || 0;
    const totalTdsOutstandingPaise = tdsStatsResult?.outstanding_tds_paise || 0;

    // 8. Net Cash Receivable into Bank (Gross Outstanding - Outstanding TDS)
    const netCashReceivablePaise = Math.max(0, totalOutstandingPaise - totalTdsOutstandingPaise);

    // 8. Pending Invoices (any unpaid invoice awaiting payment whose due date hasn't passed)
    const pendingResult = await get(
      `SELECT COUNT(*) as count FROM invoices 
       WHERE status NOT IN ('paid', 'cancelled') 
         AND (outstanding_amount_paise > 0 OR paid_amount_paise < total_amount_paise)
         AND (due_date IS NULL OR due_date >= ?)`,
      [today]
    );
    const pendingInvoices = pendingResult?.count || 0;

    // 9. Overdue Invoices (any unpaid invoice whose due_date < today)
    const overdueResult = await get(
      `SELECT COUNT(*) as count FROM invoices 
       WHERE status NOT IN ('paid', 'cancelled') 
         AND (outstanding_amount_paise > 0 OR paid_amount_paise < total_amount_paise)
         AND due_date IS NOT NULL AND due_date < ?`,
      [today]
    );
    const overdueInvoices = overdueResult?.count || 0;

    // Recent Invoices (limit 5)
    const recentInvoices = await all(
      `SELECT i.id, i.invoice_number, i.billing_month, i.invoice_date, i.due_date,
              i.total_amount_paise, i.paid_amount_paise, i.outstanding_amount_paise, i.status,
              c.company_name as customer_name, o.name as owner_name
       FROM invoices i
       LEFT JOIN customers c ON i.customer_id = c.id
       LEFT JOIN owners o ON i.owner_id = o.id
       ORDER BY i.created_at DESC
       LIMIT 5`
    );

    // Recent Payments (limit 5) from payments_receipts
    const recentPayments = await all(
      `SELECT pr.id, pr.receipt_number, pr.payment_date, pr.payment_mode,
              pr.amount_received_paise, pr.amount_received_paise as payment_amount_paise,
              pr.total_settlement_paise, pr.tds_amount_paise,
              i.invoice_number, c.company_name as customer_name,
              o.name as owner_name, o.invoice_suffix as owner_suffix
       FROM payments_receipts pr
       LEFT JOIN invoices i ON pr.invoice_id = i.id
       LEFT JOIN customers c ON pr.customer_id = c.id
       LEFT JOIN owners o ON pr.owner_id = o.id
       ORDER BY pr.id DESC
       LIMIT 5`
    );

    // Upcoming Due Dates (pending / partially paid invoices ordered by due_date ASC, limit 5)
    const upcomingDueDates = await all(
      `SELECT i.id, i.invoice_number, i.due_date, i.total_amount_paise,
              i.outstanding_amount_paise, i.status, c.company_name as customer_name, o.name as owner_name
       FROM invoices i
       LEFT JOIN customers c ON i.customer_id = c.id
       LEFT JOIN owners o ON i.owner_id = o.id
       WHERE i.status NOT IN ("paid", "cancelled")
         AND (i.outstanding_amount_paise > 0 OR i.paid_amount_paise < i.total_amount_paise)
       ORDER BY i.due_date ASC
       LIMIT 5`
    );

    // Monthly Invoice Summary (grouped by billing month, last 6 months)
    const monthlySummary = await all(
      `SELECT billing_month,
              COUNT(*) as invoice_count,
              COALESCE(SUM(total_amount_paise), 0) as total_amount_paise,
              COALESCE(SUM(paid_amount_paise), 0) as paid_amount_paise,
              COALESCE(SUM(outstanding_amount_paise), 0) as outstanding_amount_paise
       FROM invoices
       WHERE status != "cancelled"
       GROUP BY billing_month
       ORDER BY billing_month DESC
       LIMIT 6`
    );

    return res.json({
      success: true,
      data: {
        cards: {
          totalOwners,
          activeOwners,
          totalCustomers,
          activeCustomers,
          totalInvoicesThisMonth,
          thisMonthAmountPaise,
          totalInvoicesAll,
          totalInvoiceAmountPaise,
          totalPaymentsReceivedPaise,
          totalOutstandingPaise,
          totalTdsOutstandingPaise,
          netCashReceivablePaise,
          totalTdsPaise,
          pendingInvoices,
          overdueInvoices,
        },
        sections: {
          recentInvoices,
          recentPayments,
          upcomingDueDates,
          monthlySummary,
        },
        meta: {
          currentDate: today,
          currentMonth,
          currency: 'INR',
          currencySymbol: '₹',
        },
      },
    });
  } catch (error) {
    console.error('Error fetching dashboard stats:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve dashboard statistics',
      error: error.message,
    });
  }
};
