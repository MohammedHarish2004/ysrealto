import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Download,
  Building2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RotateCcw,
  Search,
  FileBarChart,
  ShieldAlert,
} from 'lucide-react';
import { reportService, customerService, ownerService } from '../../services/api';
import { formatINR } from '../../utils/formatters';
import { Card, CardHeader, CardBody } from '../../components/Card';
import { TaxYearFilter } from '../../components/TaxYearFilter';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { StatCard } from '../../components/StatCard';
import { TableSkeleton } from '../../components/Loader';
import { useToast } from '../../context/ToastContext';

export const NormalReports = () => {
  const [reportData, setReportData] = useState({
    invoices: [],
    receipts: [],
    summary: {},
    ownerBreakdown: [],
  });
  const [customers, setCustomers] = useState([]);
  const [owners, setOwners] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [customerFilter, setCustomerFilter] = useState('');
  const [billingMonthFilter, setBillingMonthFilter] = useState('');
  const [taxYearFilterVal, setTaxYearFilterVal] = useState({ year: 2026, quarter: '' });
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Table Sorting
  const [sortConfig, setSortConfig] = useState({ key: 'invoice_date', direction: 'desc' });

  const toast = useToast();

  const fetchDropdownData = async () => {
    try {
      const [cRes, oRes] = await Promise.all([
        customerService.getAll({ limit: 200 }),
        ownerService.getAll(),
      ]);
      setCustomers(cRes.data || []);
      setOwners(oRes.data || []);
    } catch (err) {
      console.error('Failed to load filter options:', err);
    }
  };

  useEffect(() => {
    fetchDropdownData();
  }, []);

  const fetchReport = useCallback(async () => {
    try {
      setLoading(true);
      const params = {};
      if (ownerFilter) params.owner_id = ownerFilter;
      if (customerFilter) params.customer_id = customerFilter;
      if (billingMonthFilter) params.billing_month = billingMonthFilter;
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;

      const res = await reportService.getFinancial(params);
      setReportData(
        res.data || {
          invoices: [],
          receipts: [],
          summary: {},
          ownerBreakdown: [],
        }
      );
    } catch (err) {
      toast.error('Failed to load normal financial report data');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [ownerFilter, customerFilter, billingMonthFilter, dateFrom, dateTo, toast]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    try {
      const [y, m, d] = dateStr.split('-');
      return `${d}/${m}/${y}`;
    } catch {
      return dateStr;
    }
  };

  const handleSort = (key) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc',
    }));
  };

  const getSortIcon = (key) => {
    if (sortConfig.key !== key) return null;
    return <span className="ml-1 text-blue-600 font-bold">{sortConfig.direction === 'asc' ? '↑' : '↓'}</span>;
  };

  // Filtered & Sorted Invoices
  const sortedInvoices = useMemo(() => {
    let list = [...(reportData.invoices || [])];

    if (searchTerm.trim()) {
      const term = searchTerm.trim().toLowerCase();
      list = list.filter(
        (i) =>
          (i.invoice_number && i.invoice_number.toLowerCase().includes(term)) ||
          (i.customer_name && i.customer_name.toLowerCase().includes(term)) ||
          (i.owner_name && i.owner_name.toLowerCase().includes(term)) ||
          (i.billing_month && i.billing_month.toLowerCase().includes(term))
      );
    }

    list.sort((a, b) => {
      let aVal = a[sortConfig.key];
      let bVal = b[sortConfig.key];
      if (typeof aVal === 'string') {
        aVal = aVal.toLowerCase();
        bVal = (bVal || '').toLowerCase();
        return sortConfig.direction === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      }
      return sortConfig.direction === 'asc' ? (aVal || 0) - (bVal || 0) : (bVal || 0) - (aVal || 0);
    });

    return list;
  }, [reportData.invoices, searchTerm, sortConfig]);

  // Aggregate Totals for Table Footer
  const invoiceTotals = useMemo(() => {
    let grossTotalPaise = 0;
    let rentAmountPaise = 0;
    let rentPaidPaise = 0;
    let rentBalancePaise = 0;
    let tdsAmountPaise = 0;
    let tdsRefundedPaise = 0;
    let tdsWithheldPaise = 0;
    let outstandingDuePaise = 0;

    const tenantSet = new Set();
    const ownerSet = new Set();

    sortedInvoices.forEach((inv) => {
      grossTotalPaise += inv.total_amount_paise || 0;
      rentAmountPaise += inv.rent_amount_paise || 0;
      rentPaidPaise += inv.rent_paid_paise || 0;
      rentBalancePaise += inv.rent_balance_paise || 0;
      tdsAmountPaise += inv.tds_amount_paise || 0;
      tdsRefundedPaise += inv.tds_refunded_paise || 0;
      tdsWithheldPaise += inv.tds_withheld_paise || 0;
      outstandingDuePaise += inv.computed_outstanding_paise || 0;

      if (inv.customer_id) tenantSet.add(inv.customer_id);
      else if (inv.customer_name) tenantSet.add(inv.customer_name);

      if (inv.owner_id) ownerSet.add(inv.owner_id);
      else if (inv.owner_name) ownerSet.add(inv.owner_name);
    });

    return {
      grossTotalPaise,
      rentAmountPaise,
      rentPaidPaise,
      rentBalancePaise,
      tdsAmountPaise,
      tdsRefundedPaise,
      tdsWithheldPaise,
      outstandingDuePaise,
      tenantCount: tenantSet.size,
      ownerCount: ownerSet.size,
      invoiceCount: sortedInvoices.length,
    };
  }, [sortedInvoices]);

  // Export Normal Report exactly as displayed in UI Table
  const handleExportNormalCSV = () => {
    if (sortedInvoices.length === 0) {
      toast.info('No invoice records to export with current filters');
      return;
    }

    const headers = [
      'Invoice #',
      'Invoice Date',
      'Billing Month',
      'Tenant',
      'Co-Owner',
      'Invoice Gross (INR)',
      'Rent Amount (INR)',
      'Rent Paid (INR)',
      'Rent Balance (INR)',
      'TDS Amount (INR)',
      'TDS Refunded (INR)',
      'TDS Withheld (INR)',
      'Total Outstanding (INR)',
      'Payment Status',
    ];

    const rows = sortedInvoices.map((inv) => [
      `"${inv.invoice_number || ''}"`,
      `"${formatDate(inv.invoice_date)}"`,
      `"${inv.billing_month || ''}"`,
      `"${(inv.customer_name || '').replace(/"/g, '""')}"`,
      `"${(inv.owner_name || '').replace(/"/g, '""')}${inv.owner_suffix ? ` [${inv.owner_suffix}]` : ''}"`,
      ((inv.total_amount_paise || 0) / 100).toFixed(2),
      ((inv.rent_amount_paise || 0) / 100).toFixed(2),
      ((inv.rent_paid_paise || 0) / 100).toFixed(2),
      ((inv.rent_balance_paise || 0) / 100).toFixed(2),
      ((inv.tds_amount_paise || 0) / 100).toFixed(2),
      ((inv.tds_refunded_paise || 0) / 100).toFixed(2),
      ((inv.tds_withheld_paise || 0) / 100).toFixed(2),
      ((inv.computed_outstanding_paise || 0) / 100).toFixed(2),
      `"${inv.payment_status || 'Unpaid'}"`,
    ]);

    // Footer Totals Row
    const totalsRow = [
      `"TOTALS (${invoiceTotals.tenantCount} Tenants, ${invoiceTotals.ownerCount} Co-Owners, ${invoiceTotals.invoiceCount} Invoices)"`,
      '""',
      '""',
      '""',
      '""',
      (invoiceTotals.grossTotalPaise / 100).toFixed(2),
      (invoiceTotals.rentAmountPaise / 100).toFixed(2),
      (invoiceTotals.rentPaidPaise / 100).toFixed(2),
      (invoiceTotals.rentBalancePaise / 100).toFixed(2),
      (invoiceTotals.tdsAmountPaise / 100).toFixed(2),
      (invoiceTotals.tdsRefundedPaise / 100).toFixed(2),
      (invoiceTotals.tdsWithheldPaise / 100).toFixed(2),
      (invoiceTotals.outstandingDuePaise / 100).toFixed(2),
      '""',
    ];

    const titleRows = [
      ['NORMAL FINANCIAL REPORT / INVOICES SUMMARY'],
      [`Generated: ${new Date().toLocaleDateString()}`],
      [],
    ];

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      titleRows.map((r) => r.join(',')).join('\n') +
      headers.join(',') +
      '\n' +
      rows.map((r) => r.join(',')).join('\n') +
      '\n' +
      totalsRow.join(',');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Normal_Financial_Report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast.success(`Exported ${sortedInvoices.length} normal report invoices to CSV / Excel`);
  };

  return (
    <div className="space-y-6">
      {/* Page Title & Export Action */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <FileBarChart className="w-5 h-5 text-blue-600" />
            Normal Reports
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Overview of invoices, co-owner distributions, rent collections, and TDS breakdowns
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="primary" size="sm" icon={Download} onClick={handleExportNormalCSV}>
            Export Excel / CSV
          </Button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <StatCard
          title="Total Gross Invoiced"
          value={formatINR(reportData.summary.totalGrossPaise || 0)}
          icon={Building2}
          variant="blue"
          subtitle={`${reportData.summary.invoiceCount || 0} Invoices Generated`}
        />
        <StatCard
          title="Net Rent Invoiced"
          value={formatINR(reportData.summary.totalRentPaise || 0)}
          icon={CheckCircle2}
          variant="green"
          subtitle="Rent after 31.2% TDS"
        />
        <StatCard
          title="Rent Paid / Collected"
          value={formatINR(reportData.summary.totalPaidPaise || 0)}
          icon={CheckCircle2}
          variant="emerald"
          subtitle="Bank transfer collections"
        />
        <StatCard
          title="Rent Balance Due"
          value={formatINR(reportData.summary.totalRentBalancePaise || 0)}
          icon={Clock}
          variant="rose"
          subtitle="Unpaid rent dues"
        />
        <StatCard
          title="Total TDS Withheld"
          value={formatINR(reportData.summary.totalTdsWithheldPaise || 0)}
          icon={AlertTriangle}
          variant="purple"
          subtitle="Govt TDS with holdings"
        />
        <StatCard
          title="Total Outstanding"
          value={formatINR(reportData.summary.totalOutstandingPaise || 0)}
          icon={ShieldAlert}
          variant="amber"
          subtitle="Rent balance + TDS dues"
        />
      </div>

      {/* Filter Bar */}
      <Card>
        <CardBody className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-[1.2fr_1fr_1fr_1fr_minmax(260px,1.8fr)_0.9fr_auto] gap-3 items-end text-xs">
            {/* Search */}
            <div className="w-full">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Search</label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Invoice #, tenant, owner..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>
            </div>

            {/* Tenant Filter */}
            <div className="w-full">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Tenant</label>
              <select
                value={customerFilter}
                onChange={(e) => setCustomerFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600 truncate"
              >
                <option value="">All Tenants</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.company_name}
                  </option>
                ))}
              </select>
            </div>

            {/* Co-Owner Filter */}
            <div className="w-full">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Co-Owner</label>
              <select
                value={ownerFilter}
                onChange={(e) => setOwnerFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600 truncate"
              >
                <option value="">All Co-Owners</option>
                {owners.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} [{o.invoice_suffix}]
                  </option>
                ))}
              </select>
            </div>

            {/* Tax Year Filter */}
            <div className="w-full">
              <TaxYearFilter
                value={taxYearFilterVal}
                onChange={(val) => {
                  setTaxYearFilterVal(val);
                  setDateFrom(val.dateFrom);
                  setDateTo(val.dateTo);
                }}
              />
            </div>

            {/* Date Range */}
            <div className="w-full">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Date Range</label>
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setTaxYearFilterVal((prev) => ({ ...prev, quarter: '' }));
                  }}
                  className="w-full min-w-0 px-2 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
                <span className="text-slate-400 text-xs text-center shrink-0">-</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setTaxYearFilterVal((prev) => ({ ...prev, quarter: '' }));
                  }}
                  className="w-full min-w-0 px-2 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>
            </div>

            {/* Billing Month */}
            <div className="w-full">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Billing Month</label>
              <input
                type="month"
                value={billingMonthFilter}
                onChange={(e) => setBillingMonthFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>

            {/* Reset */}
            <div className="w-full sm:w-auto">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchTerm('');
                  setOwnerFilter('');
                  setCustomerFilter('');
                  setBillingMonthFilter('');
                  setTaxYearFilterVal({ year: 2026, quarter: '' });
                  setDateFrom('');
                  setDateTo('');
                }}
                className="w-full sm:w-auto whitespace-nowrap text-slate-600 hover:text-slate-900 h-[32px] px-3 border-slate-200"
                title="Reset all filters"
              >
                <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                Reset Filters
              </Button>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Normal Report Table: Invoice-by-Invoice Overview */}
      <Card>
        <CardHeader
          title="Financial Invoices Statement"
          subtitle={`Showing ${sortedInvoices.length} invoices matching active filters`}
        />
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-4">
              <TableSkeleton rows={5} cols={13} />
            </div>
          ) : sortedInvoices.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs">
              No invoice records found for the selected filters.
            </div>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold text-[11px] uppercase tracking-wider">
                {/* Group Band */}
                <tr className="border-b border-slate-200 text-[10px]">
                  <th colSpan={5} className="py-2 px-3 text-left font-bold text-slate-700 bg-slate-100/90 tracking-wider border-r-2 border-slate-300">
                    Invoice Details
                  </th>
                  <th colSpan={3} className="py-2 px-3 text-center font-bold text-emerald-800 bg-emerald-50/80 tracking-wider border-r-2 border-slate-300">
                    Rent Breakdown
                  </th>
                  <th colSpan={3} className="py-2 px-3 text-center font-bold text-amber-900 bg-amber-50/80 tracking-wider border-r-2 border-slate-300">
                    TDS Breakdown
                  </th>
                  <th colSpan={1} className="py-2 px-3 text-center font-bold text-rose-900 bg-rose-100/70 tracking-wider border-r-2 border-slate-300">
                    Outstanding
                  </th>
                  <th colSpan={1} className="py-2 px-3 text-center font-bold text-slate-700 bg-slate-100/90 tracking-wider">
                    Status
                  </th>
                </tr>

                {/* Individual Headers */}
                <tr className="bg-slate-50/90">
                  <th className="py-3 px-3 cursor-pointer hover:bg-slate-100/60 select-none whitespace-nowrap" onClick={() => handleSort('invoice_date')}>
                    <div className="flex items-center gap-1">
                      <span>Date</span>
                      {getSortIcon('invoice_date')}
                    </div>
                  </th>
                  <th className="py-3 px-3 cursor-pointer hover:bg-slate-100/60 select-none whitespace-nowrap" onClick={() => handleSort('invoice_number')}>
                    <div className="flex items-center gap-1">
                      <span>Invoice #</span>
                      {getSortIcon('invoice_number')}
                    </div>
                  </th>
                  <th className="py-3 px-3 cursor-pointer hover:bg-slate-100/60 select-none" onClick={() => handleSort('customer_name')}>
                    <div className="flex items-center gap-1">
                      <span>Tenant</span>
                      {getSortIcon('customer_name')}
                    </div>
                  </th>
                  <th className="py-3 px-3 cursor-pointer hover:bg-slate-100/60 select-none whitespace-nowrap" onClick={() => handleSort('owner_name')}>
                    <div className="flex items-center gap-1">
                      <span>Co-Owner</span>
                      {getSortIcon('owner_name')}
                    </div>
                  </th>
                  <th className="py-3 px-3 text-right cursor-pointer hover:bg-slate-100/60 select-none whitespace-nowrap border-r-2 border-slate-300" onClick={() => handleSort('total_amount_paise')}>
                    <div className="flex items-center justify-end gap-1">
                      <span>Invoice Amount</span>
                      {getSortIcon('total_amount_paise')}
                    </div>
                  </th>

                  <th className="py-3 px-3 text-right cursor-pointer hover:bg-emerald-100/50 select-none whitespace-nowrap bg-emerald-50/20" onClick={() => handleSort('rent_amount_paise')}>
                    <div className="flex items-center justify-end gap-1">
                      <span className="text-emerald-900 font-semibold">Rent Amount</span>
                      {getSortIcon('rent_amount_paise')}
                    </div>
                  </th>
                  <th className="py-3 px-3 text-right cursor-pointer hover:bg-emerald-100/50 select-none whitespace-nowrap bg-emerald-50/20" onClick={() => handleSort('rent_paid_paise')}>
                    <div className="flex items-center justify-end gap-1">
                      <span className="text-emerald-900 font-semibold">Rent Paid</span>
                      {getSortIcon('rent_paid_paise')}
                    </div>
                  </th>
                  <th className="py-3 px-3 text-right cursor-pointer hover:bg-emerald-100/50 select-none whitespace-nowrap bg-emerald-50/20 border-r-2 border-slate-300" onClick={() => handleSort('rent_balance_paise')}>
                    <div className="flex items-center justify-end gap-1">
                      <span className="text-rose-700 font-semibold">Rent Balance</span>
                      {getSortIcon('rent_balance_paise')}
                    </div>
                  </th>

                  <th className="py-3 px-3 text-right cursor-pointer hover:bg-amber-100/50 select-none whitespace-nowrap bg-amber-50/20" onClick={() => handleSort('tds_amount_paise')}>
                    <div className="flex items-center justify-end gap-1">
                      <span className="text-amber-900 font-semibold">TDS Amount</span>
                      {getSortIcon('tds_amount_paise')}
                    </div>
                  </th>
                  <th className="py-3 px-3 text-right cursor-pointer hover:bg-purple-100/50 select-none whitespace-nowrap bg-purple-50/20 text-purple-900" onClick={() => handleSort('tds_refunded_paise')}>
                    <div className="flex items-center justify-end gap-1">
                      <span className="font-semibold">TDS Refunded</span>
                      {getSortIcon('tds_refunded_paise')}
                    </div>
                  </th>
                  <th className="py-3 px-3 text-right cursor-pointer hover:bg-amber-100/50 select-none whitespace-nowrap bg-amber-50/20 border-r-2 border-slate-300" onClick={() => handleSort('tds_withheld_paise')}>
                    <div className="flex items-center justify-end gap-1">
                      <span className="text-amber-900 font-semibold">TDS Withheld</span>
                      {getSortIcon('tds_withheld_paise')}
                    </div>
                  </th>

                  <th className="py-3 px-3 text-right cursor-pointer hover:bg-rose-200/50 select-none whitespace-nowrap bg-rose-100/50 border-r-2 border-slate-300" onClick={() => handleSort('computed_outstanding_paise')}>
                    <div className="flex items-center justify-end gap-1">
                      <span className="text-rose-900 font-bold">Outstanding</span>
                      {getSortIcon('computed_outstanding_paise')}
                    </div>
                  </th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {sortedInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/50 transition">
                    <td className="py-3 px-3 text-slate-500 whitespace-nowrap">{formatDate(inv.invoice_date)}</td>
                    <td className="py-3 px-3 font-bold text-slate-900 whitespace-nowrap font-mono">{inv.invoice_number}</td>
                    <td className="py-3 px-3 font-medium text-slate-900">{inv.customer_name.slice(0, 15) + "..."}</td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="font-medium text-slate-800">{inv.owner_name.slice(0, 15) + "..."}</span>
                      <span className="text-[10px] text-slate-400 ml-1">[{inv.owner_suffix}]</span>
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-slate-900 border-r-2 border-slate-300 whitespace-nowrap">
                      {formatINR(inv.total_amount_paise)}
                    </td>

                    <td className="py-3 px-3 text-right font-medium text-slate-700 bg-emerald-50/10 whitespace-nowrap">
                      {formatINR(inv.rent_amount_paise)}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-emerald-600 bg-emerald-50/10 whitespace-nowrap">
                      {formatINR(inv.rent_paid_paise)}
                    </td>
                    <td className={`py-3 px-3 text-right font-bold bg-emerald-50/10 border-r-2 border-slate-300 whitespace-nowrap ${inv.rent_balance_paise > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                      {formatINR(inv.rent_balance_paise)}
                    </td>

                    <td className="py-3 px-3 text-right font-medium text-slate-600 bg-amber-50/10 whitespace-nowrap">
                      {formatINR(inv.tds_amount_paise)}
                    </td>
                    <td className={`py-3 px-3 text-right font-semibold bg-purple-50/20 whitespace-nowrap ${inv.tds_refunded_paise > 0 ? 'text-purple-700 font-bold' : 'text-slate-400'}`}>
                      {inv.tds_refunded_paise > 0 ? formatINR(inv.tds_refunded_paise) : '—'}
                    </td>
                    <td className={`py-3 px-3 text-right font-bold bg-amber-50/10 border-r-2 border-slate-300 whitespace-nowrap ${inv.tds_withheld_paise > 0 ? 'text-amber-800' : 'text-slate-400'}`}>
                      {inv.tds_withheld_paise > 0 ? formatINR(inv.tds_withheld_paise) : '—'}
                    </td>

                    <td className={`py-3 px-3 text-right font-bold border-r-2 border-slate-300 whitespace-nowrap ${inv.computed_outstanding_paise > 0 ? 'text-rose-700 bg-rose-50/60' : 'text-emerald-600 bg-emerald-50/30'}`}>
                      {formatINR(inv.computed_outstanding_paise)}
                    </td>

                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <Badge
                        variant={
                          inv.payment_status === 'Paid'
                            ? 'green'
                            : inv.payment_status === 'Partially Paid'
                            ? 'yellow'
                            : 'red'
                        }
                      >
                        {inv.payment_status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>

              {/* Table Footer: Total Price Sums & Total Counts */}
              <tfoot className="bg-slate-100/90 border-t-2 border-slate-300 text-xs">
                <tr>
                  <td colSpan={4} className="py-3 px-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold uppercase tracking-wider text-slate-900">TOTAL</span>
                      <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full font-bold text-[11px]">
                        {invoiceTotals.tenantCount} {invoiceTotals.tenantCount === 1 ? 'Tenant' : 'Tenants'}
                      </span>
                      <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full font-bold text-[11px]">
                        {invoiceTotals.ownerCount} {invoiceTotals.ownerCount === 1 ? 'Co-Owner' : 'Co-Owners'}
                      </span>
                      <span className="text-slate-500 font-medium text-[11px]">
                        ({invoiceTotals.invoiceCount} {invoiceTotals.invoiceCount === 1 ? 'Invoice' : 'Invoices'})
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-extrabold text-slate-900 border-r-2 border-slate-300">
                    {formatINR(invoiceTotals.grossTotalPaise)}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-slate-800 bg-emerald-50/20">
                    {formatINR(invoiceTotals.rentAmountPaise)}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-emerald-700 bg-emerald-50/20">
                    {formatINR(invoiceTotals.rentPaidPaise)}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-rose-700 bg-emerald-50/20 border-r-2 border-slate-300">
                    {formatINR(invoiceTotals.rentBalancePaise)}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-slate-900 bg-amber-50/20">
                    {formatINR(invoiceTotals.tdsAmountPaise)}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-purple-900 bg-purple-50/30">
                    {formatINR(invoiceTotals.tdsRefundedPaise)}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-amber-900 bg-amber-50/20 border-r-2 border-slate-300">
                    {formatINR(invoiceTotals.tdsWithheldPaise)}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-rose-800 bg-rose-100/70 border-r-2 border-slate-300">
                    {formatINR(invoiceTotals.outstandingDuePaise)}
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </Card>

      {/* Co-Owner Distribution Breakdown */}
      <Card>
        <CardHeader
          title="Co-Owner Financial Distribution Breakdown"
          subtitle="Invoiced amounts, collections, and TDS withheld allocated per property co-owner"
        />
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-4">
              <TableSkeleton rows={4} cols={11} />
            </div>
          ) : reportData.ownerBreakdown.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs">
              No distribution data available for the selected filters.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-3">Co-Owner</th>
                  <th className="py-3 px-3">Suffix</th>
                  <th className="py-3 px-3">Bank Name</th>
                  <th className="py-3 px-3 text-right">Invoiced Amount</th>
                  <th className="py-3 px-3 text-right">Rent Amount</th>
                  <th className="py-3 px-3 text-right">Paid Rent</th>
                  <th className="py-3 px-3 text-right">Rent Balance</th>
                  <th className="py-3 px-3 text-right">TDS Amount</th>
                  <th className="py-3 px-3 text-right text-purple-800">TDS Refunded</th>
                  <th className="py-3 px-3 text-right">TDS Withheld</th>
                  <th className="py-3 px-3 text-right font-bold text-rose-700 bg-rose-50/60">Outstanding Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {reportData.ownerBreakdown.map((o) => (
                  <tr key={o.owner_id} className="hover:bg-slate-50/50">
                    <td className="py-3 px-3 font-bold text-slate-900">{o.owner_name}</td>
                    <td className="py-3 px-3 font-mono font-bold text-blue-600">[{o.invoice_suffix}]</td>
                    <td className="py-3 px-3 text-slate-500">{o.bank_name || '-'}</td>
                    <td className="py-3 px-3 text-right font-bold text-slate-900">{formatINR(o.invoiced_amount_paise)}</td>
                    <td className="py-3 px-3 text-right font-medium text-slate-700">{formatINR(o.rent_amount_paise)}</td>
                    <td className="py-3 px-3 text-right font-semibold text-emerald-600">{formatINR(o.paid_rent_paise)}</td>
                    <td className={`py-3 px-3 text-right font-bold ${o.rent_balance_paise > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                      {formatINR(o.rent_balance_paise)}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-600">{formatINR(o.tds_amount_paise)}</td>
                    <td className={`py-3 px-3 text-right font-semibold ${o.tds_refunded_paise > 0 ? 'text-purple-700 font-bold' : 'text-slate-400'}`}>
                      {o.tds_refunded_paise > 0 ? formatINR(o.tds_refunded_paise) : '—'}
                    </td>
                    <td className={`py-3 px-3 text-right font-bold ${o.tds_withheld_paise > 0 ? 'text-amber-800' : 'text-slate-400'}`}>
                      {o.tds_withheld_paise > 0 ? formatINR(o.tds_withheld_paise) : '—'}
                    </td>
                    <td className={`py-3 px-3 text-right font-bold ${o.outstanding_due_paise > 0 ? 'text-rose-700 bg-rose-50/60' : 'text-emerald-600'}`}>
                      {formatINR(o.outstanding_due_paise)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-100/90 border-t-2 border-slate-300 font-bold text-xs">
                <tr>
                  <td colSpan={3} className="py-3 px-3 text-slate-800 font-extrabold uppercase">
                    TOTAL ({reportData.ownerBreakdown.length} Co-Owners)
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-slate-900">
                    {formatINR(reportData.ownerBreakdown.reduce((s, o) => s + (o.invoiced_amount_paise || 0), 0))}
                  </td>
                  <td className="py-3 px-3 text-right font-medium text-slate-800">
                    {formatINR(reportData.ownerBreakdown.reduce((s, o) => s + (o.rent_amount_paise || 0), 0))}
                  </td>
                  <td className="py-3 px-3 text-right font-semibold text-emerald-700">
                    {formatINR(reportData.ownerBreakdown.reduce((s, o) => s + (o.paid_rent_paise || 0), 0))}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-rose-700">
                    {formatINR(reportData.ownerBreakdown.reduce((s, o) => s + (o.rent_balance_paise || 0), 0))}
                  </td>
                  <td className="py-3 px-3 text-right text-slate-800">
                    {formatINR(reportData.ownerBreakdown.reduce((s, o) => s + (o.tds_amount_paise || 0), 0))}
                  </td>
                  <td className="py-3 px-3 text-right text-purple-900">
                    {formatINR(reportData.ownerBreakdown.reduce((s, o) => s + (o.tds_refunded_paise || 0), 0))}
                  </td>
                  <td className="py-3 px-3 text-right text-amber-900">
                    {formatINR(reportData.ownerBreakdown.reduce((s, o) => s + (o.tds_withheld_paise || 0), 0))}
                  </td>
                  <td className="py-3 px-3 text-right text-rose-800 bg-rose-50/60 font-extrabold">
                    {formatINR(reportData.ownerBreakdown.reduce((s, o) => s + (o.outstanding_due_paise || 0), 0))}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </Card>
    </div>
  );
};
