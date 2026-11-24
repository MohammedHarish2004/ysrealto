import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Building2,
  CalendarDays,
  CircleDollarSign,
  CheckCircle2,
  Clock,
  Percent,
  AlertTriangle,
  AlertOctagon,
  FileText,
  Receipt,
  ArrowRight,
  TrendingUp,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { dashboardService } from '../services/api';
import { formatINR, formatDate, formatBillingMonth } from '../utils/formatters';
import { Card, CardHeader, CardBody } from '../components/Card';
import { StatCard } from '../components/StatCard';
import { Badge } from '../components/Badge';
import { EmptyState } from '../components/EmptyState';
import { PageLoader } from '../components/Loader';
import { Button } from '../components/Button';
import { useToast } from '../context/ToastContext';

export const Dashboard = ({ isRefreshing, setIsRefreshing }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [scheduleTab, setScheduleTab] = useState('overdue');
  const toast = useToast();

  const fetchDashboardData = useCallback(async (isManualRefresh = false) => {
    try {
      if (isManualRefresh && setIsRefreshing) setIsRefreshing(true);
      else setLoading(true);
      setError(null);

      const res = await dashboardService.getStats();
      if (res && res.success) {
        setData(res.data);
        if (isManualRefresh) {
          toast.success('Dashboard metrics refreshed from live database');
        }
      } else {
        throw new Error(res?.message || 'Failed to fetch dashboard data');
      }
    } catch (err) {
      console.error('Dashboard fetch error:', err);
      setError(err.message || 'An error occurred while connecting to the server');
      toast.error('Unable to load dashboard data. Check server connection.');
    } finally {
      setLoading(false);
      if (setIsRefreshing) setIsRefreshing(false);
    }
  }, [setIsRefreshing]);

  useEffect(() => {
    fetchDashboardData(false);
  }, [fetchDashboardData]);

  if (loading && !data) {
    return <PageLoader message="Loading Y's rialto Managing System dashboard..." />;
  }

  if (error && !data) {
    return (
      <div className="max-w-2xl mx-auto py-12 px-4 text-center">
        <div className="w-16 h-16 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 mx-auto mb-4">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h3 className="text-lg font-bold text-slate-900 mb-2">Failed to Load Dashboard</h3>
        <p className="text-sm text-slate-600 mb-6">{error}</p>
        <Button variant="primary" onClick={() => fetchDashboardData(true)}>
          Retry Connection
        </Button>
      </div>
    );
  }

  const { cards = {}, sections = {}, meta = {} } = data || {};
  const {
    totalOwners = 0,
    activeOwners = 0,
    totalCustomers = 0,
    activeCustomers = 0,
    totalInvoicesThisMonth = 0,
    thisMonthAmountPaise = 0,
    totalInvoiceAmountPaise = 0,
    totalPaymentsReceivedPaise = 0,
    totalOutstandingPaise = 0,
    totalTdsOutstandingPaise = 0,
    netCashReceivablePaise = 0,
    totalTdsPaise = 0,
    pendingInvoices = 0,
    overdueInvoices = 0,
  } = cards;

  const {
    recentInvoices = [],
    recentPayments = [],
    upcomingDueDates = [],
    overdueInvoicesList = [],
    monthlySummary = [],
  } = sections;

  return (
    <div className="space-y-8">
      {/* Welcome Banner / Overview bar */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-blue-950 rounded-2xl p-6 text-white shadow-md border border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs text-slate-400">
                {meta?.currentDate ? `System Date: ${formatDate(meta.currentDate)}` : 'Live System'}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Financial & Rental Overview
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl leading-relaxed">
              Real-time summary of property owners, tenants, rental invoices, payments, and TDS collections.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="bg-white/10 backdrop-blur-xs rounded-xl p-3 border border-white/10 text-right">
              <div className="text-[11px] text-slate-300 uppercase font-medium">Billing Period</div>
              <div className="text-sm font-bold text-white">
                {meta?.currentMonth ? formatBillingMonth(meta.currentMonth) : 'Current'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 9 Required Dashboard Metric Cards */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-800 uppercase tracking-wider">
            Key Financial & Entity Metrics
          </h2>
          <span className="text-xs text-slate-500">Live SQLite Database Values</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* 1. Total Owners */}
          <StatCard
            title="Total Owners"
            value={totalOwners}
            subtitle={`${activeOwners} active owners`}
            icon={Users}
            variant="blue"
            badge={<Badge variant="default" size="sm">{activeOwners} Active</Badge>}
          />

          {/* 2. Total Customers */}
          <StatCard
            title="Total Customers"
            value={totalCustomers}
            subtitle={`${activeCustomers} active customers`}
            icon={Building2}
            variant="indigo"
            badge={<Badge variant="default" size="sm">{activeCustomers} Active</Badge>}
          />

          {/* 3. Total Invoices This Month */}
          <StatCard
            title="Total Invoices This Month"
            value={totalInvoicesThisMonth}
            subtitle={`Period: ${formatINR(thisMonthAmountPaise)}`}
            icon={CalendarDays}
            variant="blue"
          />

          {/* 4. Total Invoice Amount */}
          <StatCard
            title="Total Invoice Amount"
            value={formatINR(totalInvoiceAmountPaise)}
            subtitle="Cumulative all invoices"
            icon={CircleDollarSign}
            variant="purple"
          />

          {/* 5. Total Payments Received */}
          <StatCard
            title="Total Payments Received"
            value={formatINR(totalPaymentsReceivedPaise)}
            subtitle="Cleared bank/cash receipts"
            icon={CheckCircle2}
            variant="green"
            badge={<Badge variant="paid" size="sm">Paid</Badge>}
          />

          {/* 6. Net Cash Receivable (Bank) */}
          <StatCard
            title="Net Bank Receivable"
            value={formatINR(netCashReceivablePaise)}
            subtitle={`Gross dues ${formatINR(totalOutstandingPaise)} − TDS ${formatINR(totalTdsOutstandingPaise)}`}
            icon={Clock}
            variant="orange"
            badge={
              netCashReceivablePaise > 0 ? (
                <Badge variant="pending" size="sm">Bank Cash Due</Badge>
              ) : null
            }
          />

          {/* 7. Total TDS Outstanding */}
          <StatCard
            title="Total TDS Outstanding"
            value={formatINR(totalTdsOutstandingPaise)}
            subtitle={`Tracked in TDS Page (Total: ${formatINR(totalTdsPaise)})`}
            icon={Percent}
            variant="purple"
            badge={
              totalTdsOutstandingPaise > 0 ? (
                <Badge variant="default" size="sm">TDS Credit</Badge>
              ) : null
            }
          />

          {/* 8. Pending Invoices */}
          <Link to="/invoices?rent_status=not_paid" className="block hover:opacity-95 transition-opacity">
            <StatCard
              title="Pending Invoices"
              value={pendingInvoices}
              subtitle="Awaiting payment or balance"
              icon={AlertTriangle}
              variant="amber"
              badge={<Badge variant="pending" size="sm">Pending</Badge>}
            />
          </Link>

          {/* 9. Overdue Invoices */}
          <Link to="/invoices?rent_status=overdue" className="block hover:opacity-95 transition-opacity">
            <StatCard
              title="Overdue Invoices"
              value={overdueInvoices}
              subtitle={overdueInvoices > 0 ? 'Requires immediate action' : 'No overdue invoices'}
              icon={AlertOctagon}
              variant="rose"
              badge={
                overdueInvoices > 0 ? (
                  <Badge variant="overdue" size="sm" dot>Overdue</Badge>
                ) : (
                  <Badge variant="success" size="sm">Healthy</Badge>
                )
              }
            />
          </Link>
        </div>
      </div>

      {/* Dashboard Sections: Grid of 4 key sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Section 1: Recent Invoices */}
        <Card>
          <CardHeader
            title="Recent Invoices"
            subtitle="Latest generated customer & owner invoices"
            action={
              <Badge variant="info" size="sm">
                {recentInvoices.length} Records
              </Badge>
            }
          />
          <CardBody className="p-0">
            {recentInvoices.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="No invoices created yet"
                description="Invoices will appear here automatically when generated."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-100 text-slate-500 uppercase tracking-wider font-semibold">
                    <tr>
                      <th className="px-5 py-3">Invoice #</th>
                      <th className="px-5 py-3">Customer / Owner</th>
                      <th className="px-5 py-3">Date</th>
                      <th className="px-5 py-3 text-right">Amount</th>
                      <th className="px-5 py-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/80 transition">
                        <td className="px-5 py-3.5 font-medium text-slate-900">
                          {inv.invoice_number}
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-slate-800">{inv.customer_name}</p>
                          <p className="text-[11px] text-slate-500">Owner: {inv.owner_name}</p>
                        </td>
                        <td className="px-5 py-3.5 text-slate-600">
                          {formatDate(inv.invoice_date)}
                        </td>
                        <td className="px-5 py-3.5 text-right font-semibold text-slate-900">
                          {formatINR(inv.total_amount_paise)}
                        </td>
                        <td className="px-5 py-3.5 text-center">
                          <Badge variant={inv.outstanding_amount_paise === 0 ? 'paid' : inv.status} size="sm" dot>
                            {inv.outstanding_amount_paise === 0 ? 'paid' : inv.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>

        {/* Section 2: Recent Payments */}
        <Card>
          <CardHeader
            title="Recent Payments"
            subtitle="Latest received customer rental remittances"
            action={
              <Badge variant="success" size="sm">
                {recentPayments.length} Receipts
              </Badge>
            }
          />
          <CardBody className="p-0">
            {recentPayments.length === 0 ? (
              <EmptyState
                icon={Receipt}
                title="No payments recorded yet"
                description="Payment receipts and TDS deductions will appear here once recorded."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-100 text-slate-500 uppercase tracking-wider font-semibold">
                    <tr>
                      <th className="px-5 py-3">Receipt #</th>
                      <th className="px-5 py-3">Customer / Inv</th>
                      <th className="px-5 py-3">Mode & Date</th>
                      <th className="px-5 py-3 text-right">Received</th>
                      <th className="px-5 py-3 text-right">TDS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentPayments.map((pmt) => (
                      <tr key={pmt.id} className="hover:bg-slate-50/80 transition">
                        <td className="px-5 py-3.5 font-bold text-slate-900 font-mono">
                          {pmt.receipt_number}
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-slate-800">{pmt.customer_name}</p>
                          <p className="text-[11px] text-slate-500">Ref: {pmt.invoice_number || 'Direct Payment'}</p>
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="text-slate-800">{pmt.payment_mode}</p>
                          <p className="text-[11px] text-slate-500">{formatDate(pmt.payment_date)}</p>
                        </td>
                        <td className="px-5 py-3.5 text-right font-bold text-emerald-700">
                          {formatINR(pmt.amount_received_paise || pmt.payment_amount_paise)}
                        </td>
                        <td className="px-5 py-3.5 text-right text-amber-700 font-semibold">
                          {formatINR(pmt.tds_amount_paise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>

        {/* Section 3: Due Dates & Overdue Collection */}
        <Card>
          <CardHeader
            title={scheduleTab === 'overdue' ? 'Overdue Invoices' : 'Upcoming Due Dates'}
            subtitle={
              scheduleTab === 'overdue'
                ? 'Unpaid invoices past due date requiring immediate collection'
                : 'Outstanding invoices scheduled for upcoming settlement'
            }
            action={
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => setScheduleTab('overdue')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-all flex items-center gap-1.5 ${
                    scheduleTab === 'overdue'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <AlertOctagon className="w-3.5 h-3.5" />
                  <span>Overdue</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      scheduleTab === 'overdue' ? 'bg-white/25 text-white' : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {overdueInvoices}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setScheduleTab('upcoming')}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-all flex items-center gap-1.5 ${
                    scheduleTab === 'upcoming'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Upcoming</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      scheduleTab === 'upcoming' ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {upcomingDueDates.length}
                  </span>
                </button>
              </div>
            }
          />
          <CardBody className="p-0">
            {scheduleTab === 'overdue' ? (
              overdueInvoicesList.length === 0 ? (
                <EmptyState
                  icon={CheckCircle2}
                  title="No overdue invoices"
                  description="All customer invoices are settled or within their payment terms."
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {overdueInvoicesList.map((item) => {
                    const dueDateObj = item.due_date ? new Date(item.due_date) : null;
                    let overdueDays = 0;
                    if (dueDateObj) {
                      const diffTime = new Date().getTime() - dueDateObj.getTime();
                      overdueDays = Math.max(1, Math.round(diffTime / (1000 * 60 * 60 * 24)));
                    }
                    return (
                      <div
                        key={item.id}
                        className="p-4 flex items-center justify-between hover:bg-rose-50/30 transition"
                      >
                        <div>
                          <p className="text-xs font-semibold text-slate-900">{item.customer_name}</p>
                          <p className="text-[11px] text-slate-500">
                            Invoice: <span className="font-bold text-slate-700">{item.invoice_number}</span> • Owner: {item.owner_name}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-bold text-rose-600">
                            {formatINR(item.outstanding_amount_paise)}
                          </p>
                          <span className="inline-flex items-center text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                            Overdue {overdueDays} day{overdueDays > 1 ? 's' : ''} ({formatDate(item.due_date)})
                          </span>
                        </div>
                      </div>
                    );
                  })}
                  <div className="p-3 bg-slate-50/80 text-center border-t border-slate-100">
                    <Link
                      to="/invoices?rent_status=overdue"
                      className="text-xs font-semibold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1"
                    >
                      View all {overdueInvoices} overdue invoices in Invoices List
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              )
            ) : (
              upcomingDueDates.length === 0 ? (
                <EmptyState
                  icon={Clock}
                  title="No upcoming due dates"
                  description="All current invoices are settled or overdue. Future billing cycles will appear here."
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {upcomingDueDates.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 flex items-center justify-between hover:bg-slate-50/80 transition"
                    >
                      <div>
                        <p className="text-xs font-semibold text-slate-900">{item.customer_name}</p>
                        <p className="text-[11px] text-slate-500">
                          Invoice: <span className="font-bold text-slate-700">{item.invoice_number}</span> • Owner: {item.owner_name}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-bold text-slate-900">
                          {formatINR(item.outstanding_amount_paise)}
                        </p>
                        <p className="text-[11px] text-blue-600 font-medium">Due: {formatDate(item.due_date)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}
          </CardBody>
        </Card>

        {/* Section 4: Monthly Invoice Summary */}
        <Card>
          <CardHeader
            title="Monthly Invoice Summary"
            subtitle="Month-on-month billing and collection breakdown"
          />
          <CardBody className="p-0">
            {monthlySummary.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="No monthly billing history"
                description="Historical monthly breakdowns will aggregate here once billing cycles are run."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-100 text-slate-500 uppercase tracking-wider font-semibold">
                    <tr>
                      <th className="px-5 py-3">Month</th>
                      <th className="px-5 py-3 text-center">Invoices</th>
                      <th className="px-5 py-3 text-right">Invoiced</th>
                      <th className="px-5 py-3 text-right">Collected</th>
                      <th className="px-5 py-3 text-right">Outstanding</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {monthlySummary.map((m, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/80 transition">
                        <td className="px-5 py-3.5 font-semibold text-slate-900">
                          {formatBillingMonth(m.billing_month)}
                        </td>
                        <td className="px-5 py-3.5 text-center text-slate-700">
                          {m.invoice_count}
                        </td>
                        <td className="px-5 py-3.5 text-right font-medium text-slate-900">
                          {formatINR(m.total_amount_paise)}
                        </td>
                        <td className="px-5 py-3.5 text-right font-medium text-emerald-700">
                          {formatINR(m.paid_amount_paise)}
                        </td>
                        <td className="px-5 py-3.5 text-right font-semibold text-rose-700">
                          {formatINR(m.outstanding_amount_paise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
};

export default Dashboard;
