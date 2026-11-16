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

    // 5. Total Payments Received
    const paymentsResult = await get(
      'SELECT COUNT(*) as count, COALESCE(SUM(payment_amount_paise), 0) as received_paise, COALESCE(SUM(tds_amount_paise), 0) as tds_paise FROM payments'
    );
    const totalPaymentsReceivedPaise = paymentsResult?.received_paise || 0;

    // 6. Total Outstanding
    const totalOutstandingPaise = allInvoicesResult?.outstanding_paise || 0;

    // 7. Total TDS
    const totalTdsPaise = paymentsResult?.tds_paise || 0;

    // 8. Pending Invoices (pending or partially_paid)
    const pendingResult = await get(
      'SELECT COUNT(*) as count FROM invoices WHERE status IN ("pending", "partially_paid")'
    );
    const pendingInvoices = pendingResult?.count || 0;

    // 9. Overdue Invoices (not paid or cancelled, and due_date < today)
    const overdueResult = await get(
      'SELECT COUNT(*) as count FROM invoices WHERE status NOT IN ("paid", "cancelled") AND due_date < ?',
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

    // Recent Payments (limit 5)
    const recentPayments = await all(
      `SELECT p.id, p.receipt_number, p.payment_date, p.payment_mode,
              p.payment_amount_paise, p.tds_amount_paise, p.total_credit_paise,
              i.invoice_number, c.company_name as customer_name
       FROM payments p
       LEFT JOIN invoices i ON p.invoice_id = i.id
       LEFT JOIN customers c ON i.customer_id = c.id
       ORDER BY p.payment_date DESC, p.created_at DESC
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
