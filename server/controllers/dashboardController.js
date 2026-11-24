import { get, all, run } from '../database/db.js';

export const getDashboardStats = async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const currentMonth = today.substring(0, 7); // 'YYYY-MM'

    // Synchronize invoice statuses in database so all dashboard values are 100% accurate:
    // 1. Invoices with 0 outstanding balance and paid amount > 0 are marked as 'paid'
    await run(
      `UPDATE invoices 
       SET status = 'paid', updated_at = CURRENT_TIMESTAMP 
       WHERE status != 'paid' AND status != 'cancelled' AND outstanding_amount_paise = 0 AND paid_amount_paise > 0`
    );

    // 2. Invoices with outstanding balance > 0 whose due date has passed are marked as 'overdue'
    await run(
      `UPDATE invoices 
       SET status = 'overdue', updated_at = CURRENT_TIMESTAMP 
       WHERE status != 'overdue' AND status != 'cancelled' AND due_date < ? AND outstanding_amount_paise > 0`,
      [today]
    );

    // 3. Invoices with due date on or after today and 0 paid amount are marked as 'pending'
    await run(
      `UPDATE invoices 
       SET status = 'pending', updated_at = CURRENT_TIMESTAMP 
       WHERE status = 'overdue' AND due_date >= ? AND paid_amount_paise = 0`,
      [today]
    );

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
      'SELECT COUNT(*) as count, COALESCE(SUM(total_amount_paise), 0) as amount_paise FROM invoices WHERE billing_month = ? AND status != "cancelled"',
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

    // 8. Net Cash Receivable into Bank (invoices.outstanding_amount_paise is already net rent due into bank)
    const netCashReceivablePaise = totalOutstandingPaise;

    // 9. Pending Invoices (any unpaid invoice awaiting payment whose due date hasn't passed)
    const pendingResult = await get(
      `SELECT COUNT(*) as count FROM invoices 
       WHERE status != 'cancelled' 
         AND outstanding_amount_paise > 0
         AND (due_date IS NULL OR due_date >= ?)`,
      [today]
    );
    const pendingInvoices = pendingResult?.count || 0;

    // 10. Overdue Invoices (any unpaid invoice with remaining balance whose due_date < today)
    const overdueResult = await get(
      `SELECT COUNT(*) as count FROM invoices 
       WHERE status != 'cancelled' 
         AND outstanding_amount_paise > 0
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

    // Upcoming Due Dates (strictly invoices whose due_date >= today with balance > 0, limit 5)
    const upcomingDueDates = await all(
      `SELECT i.id, i.invoice_number, i.due_date, i.total_amount_paise,
              i.outstanding_amount_paise, i.status, c.company_name as customer_name, o.name as owner_name
       FROM invoices i
       LEFT JOIN customers c ON i.customer_id = c.id
       LEFT JOIN owners o ON i.owner_id = o.id
       WHERE i.status != "cancelled"
         AND i.outstanding_amount_paise > 0
         AND i.due_date >= ?
       ORDER BY i.due_date ASC
       LIMIT 5`,
      [today]
    );

    // Overdue Invoices List (unpaid invoices whose due_date < today, ordered oldest first, limit 5)
    const overdueInvoicesList = await all(
      `SELECT i.id, i.invoice_number, i.due_date, i.total_amount_paise,
              i.outstanding_amount_paise, i.status, c.company_name as customer_name, o.name as owner_name
       FROM invoices i
       LEFT JOIN customers c ON i.customer_id = c.id
       LEFT JOIN owners o ON i.owner_id = o.id
       WHERE i.status != "cancelled"
         AND i.outstanding_amount_paise > 0
         AND i.due_date < ?
       ORDER BY i.due_date ASC
       LIMIT 5`,
      [today]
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
          overdueInvoicesList,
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
