import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Download,
  Building2,
  CheckCircle2,
  Clock,
  Calculator,
  ShieldCheck,
  FileText,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { reportService, ownerService, customerService } from '../../services/api';
import { Card, CardHeader, CardBody } from '../../components/Card';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { StatCard } from '../../components/StatCard';
import { TableSkeleton } from '../../components/Loader';
import { formatINR, formatDate } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';

export const ReportsList = () => {
  const [reportData, setReportData] = useState({
    invoices: [],
    receipts: [],
    tdsRefundedRecords: [],
    ownerBreakdown: [],
    summary: {
      totalInvoicedPaise: 0,
      totalPaidPaise: 0,
      totalRentOutstandingPaise: 0,
      totalNetReceivedPaise: 0,
      totalTdsPaise: 0,
      totalTdsRefundedPaise: 0,
    },
  });
  const [owners, setOwners] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [ownerFilter, setOwnerFilter] = useState('');
  const [customerFilter, setCustomerFilter] = useState('');
  const [billingMonthFilter, setBillingMonthFilter] = useState('');
  const [taxYear, setTaxYear] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Statement Sorting
  const [statementSort, setStatementSort] = useState({
    key: 'invoice_date',
    direction: 'desc',
  });

  // Dynamic Tax Year options:
  // Starts from base 2026-2027 and dynamically includes financial years up to the CURRENT active financial year.
  // Never shows future years that haven't arrived yet!
  const taxYearOptions = useMemo(() => {
    const baseStartYear = 2026;
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth(); // 0 = Jan, 3 = Apr
    const currentFyStartYear = currentMonth >= 3 ? currentYear : currentYear - 1;
    const maxYear = Math.max(baseStartYear, currentFyStartYear);

    const options = [];
    for (let y = baseStartYear; y <= maxYear; y++) {
      const nextY = y + 1;
      const shortNext = String(nextY).slice(2);
      options.push({
        value: `${y}-${nextY}`,
        label: `FY ${y}–${shortNext} (Apr 1, ${y} – Mar 31, ${nextY})`,
      });
    }
    return options;
  }, []);

  const handleTaxYearChange = (year) => {
    setTaxYear(year);
    if (!year) {
      setDateFrom('');
      setDateTo('');
      return;
    }
    const [startYear, endYear] = year.split('-').map(Number);
    setDateFrom(`${startYear}-04-01`);
    setDateTo(`${endYear}-03-31`);
  };

  const handleDateFromChange = (val) => {
    setDateFrom(val);
    setTaxYear('');
  };

  const handleDateToChange = (val) => {
    setDateTo(val);
    setTaxYear('');
  };

  const toast = useToast();

  useEffect(() => {
    const loadMasters = async () => {
      try {
        const [oRes, cRes] = await Promise.all([
          ownerService.getAll(),
          customerService.getAll(),
        ]);
        if (oRes?.success) setOwners(oRes.data || []);
        if (cRes?.success) setCustomers(cRes.data || []);
      } catch (err) {
        console.error('Error loading report filters:', err);
      }
    };
    loadMasters();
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
      if (res && res.success) {
        setReportData(res.data);
      }
    } catch (err) {
      console.error('Error fetching financial report:', err);
      toast.error(err.message || 'Failed to fetch report data');
    } finally {
      setLoading(false);
    }
  }, [ownerFilter, customerFilter, billingMonthFilter, dateFrom, dateTo, toast]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  // Helper to extract clean Bank Name from multi-line bank details text
  const extractBankName = (bankDetails) => {
    if (!bankDetails) return '—';
    const match = bankDetails.match(/Bank(?:\s+Name)?\s*:\s*([^\r\n]+)/i);
    if (match && match[1]) return match[1].trim();
    const lines = bankDetails.split('\n').map((l) => l.trim()).filter(Boolean);
    const bankLine = lines.find((l) => /bank/i.test(l));
    if (bankLine) return bankLine.replace(/.*:\s*/, '').trim();
    return lines[0] || '—';
  };

  const parseNumberAndSuffix = (str) => {
    const match = String(str || '').match(/^(\d+)(.*)$/);
    if (match) {
      return { num: parseInt(match[1], 10), suffix: match[2] || '' };
    }
    return { num: 0, suffix: String(str || '') };
  };

  // Statement Sorting Handler
  const handleStatementSort = (key) => {
    setStatementSort((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'desc' ? 'asc' : 'desc',
    }));
  };

  const getSortIcon = (key) => {
    if (statementSort.key !== key) return <ArrowUpDown className="w-3 h-3 text-slate-400" />;
    return statementSort.direction === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-blue-600" />
    ) : (
      <ArrowDown className="w-3 h-3 text-blue-600" />
    );
  };

  // Sorted Invoices for Complete Statement
  const sortedInvoices = useMemo(() => {
    const list = [...(reportData.invoices || [])];
    if (!statementSort.key) return list;

    return list.sort((a, b) => {
      if (statementSort.key === 'invoice_date') {
        const dateA = new Date(a.invoice_date || 0).getTime();
        const dateB = new Date(b.invoice_date || 0).getTime();
        if (dateA !== dateB) {
          return statementSort.direction === 'asc' ? dateA - dateB : dateB - dateA;
        }
        return Number(b.invoice_id || 0) - Number(a.invoice_id || 0);
      }

      if (statementSort.key === 'invoice_number') {
        const rA = parseNumberAndSuffix(a.invoice_number);
        const rB = parseNumberAndSuffix(b.invoice_number);
        if (rA.num !== rB.num) {
          return statementSort.direction === 'asc' ? rA.num - rB.num : rB.num - rA.num;
        }
        return statementSort.direction === 'asc'
          ? rA.suffix.localeCompare(rB.suffix)
          : rB.suffix.localeCompare(rA.suffix);
      }

      let aVal = a[statementSort.key];
      let bVal = b[statementSort.key];

      if (aVal === undefined || aVal === null) aVal = '';
      if (bVal === undefined || bVal === null) bVal = '';

      if (typeof aVal === 'string') {
        if (aVal !== bVal) {
          return statementSort.direction === 'asc'
            ? aVal.localeCompare(bVal, undefined, { numeric: true })
            : bVal.localeCompare(aVal, undefined, { numeric: true });
        }
        return Number(b.invoice_id || 0) - Number(a.invoice_id || 0);
      }

      if (aVal !== bVal) {
        return statementSort.direction === 'asc' ? aVal - bVal : bVal - aVal;
      }
      return Number(b.invoice_id || 0) - Number(a.invoice_id || 0);
    });
  }, [reportData.invoices, statementSort]);

  // Single Unified Export to CSV / Excel (Complete Statement, Co-Owner Breakdown, and TDS Settlements)
  const handleExportCSV = () => {
    const invoices = sortedInvoices || [];
    if (invoices.length === 0) {
      toast.info('No statement records to export');
      return;
    }

    const totalRow = [
      '"TOTAL"',
      '""',
      '""',
      '""',
      '""',
      '""',
      (invoices.reduce((s, i) => s + (i.total_amount_paise || 0), 0) / 100).toFixed(2),
      (invoices.reduce((s, i) => s + (i.rent_paid_paise || 0), 0) / 100).toFixed(2),
      (invoices.reduce((s, i) => s + (i.rent_balance_paise || 0), 0) / 100).toFixed(2),
      (invoices.reduce((s, i) => s + (i.tds_withheld_paise || 0), 0) / 100).toFixed(2),
      (invoices.reduce((s, i) => s + (i.tds_received_paise || 0), 0) / 100).toFixed(2),
      (invoices.reduce((s, i) => s + (i.computed_outstanding_paise || 0), 0) / 100).toFixed(2),
      '""',
    ];

    const statementRows = [
      ['COMPLETE FINANCIAL STATEMENT'],
      [
        'Date',
        'Invoice #',
        'Billing Month',
        'Tenant / Company Name',
        'Co-Owner Name',
        'Invoice Amount (INR)',
        'Rent Paid (INR)',
        'Rent Balance (INR)',
        'TDS Withheld (INR)',
        'TDS Received (INR)',
        'Outstanding Due (INR)',
        'Payment Status',
      ],
      ...invoices.map((inv) => [
        `"${inv.invoice_date || ''}"`,
        `"${inv.invoice_number || ''}"`,
        `"${inv.billing_month || ''}"`,
        `"${(inv.customer_name || '').replace(/"/g, '""')}"`,
        `"${(inv.owner_name || '').replace(/"/g, '""')}"`,
        ((inv.total_amount_paise || 0) / 100).toFixed(2),
        ((inv.rent_paid_paise || 0) / 100).toFixed(2),
        ((inv.rent_balance_paise || 0) / 100).toFixed(2),
        ((inv.tds_withheld_paise || 0) / 100).toFixed(2),
        ((inv.tds_received_paise || 0) / 100).toFixed(2),
        ((inv.computed_outstanding_paise || 0) / 100).toFixed(2),
        `"${inv.payment_status || ''}"`,
      ]),
      totalRow,
      [],
    ];

    const ownerRows = [
      ['CO-OWNER FINANCIAL DISTRIBUTION BREAKDOWN'],
      ['Co-Owner', 'Bank Name', 'Total Invoiced (INR)', 'Paid Rent (INR)', 'Rent Balance (INR)', 'TDS Withheld (INR)', 'TDS Refunded (INR)', 'Outstanding Rent (INR)'],
      ...reportData.ownerBreakdown.map((o) => [
        `"${o.owner_name}"`,
        `"${extractBankName(o.bank_details)}"`,
        (o.invoiced_paise / 100).toFixed(2),
        (o.paid_paise / 100).toFixed(2),
        ((o.rent_balance_paise || 0) / 100).toFixed(2),
        (o.tds_paise / 100).toFixed(2),
        ((o.tds_refunded_paise || 0) / 100).toFixed(2),
        (o.outstanding_paise / 100).toFixed(2),
      ]),
    ];

    const allRows = [...statementRows, ...ownerRows];
    const csvContent = '\uFEFF' + allRows.map((e) => e.join(',')).join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Ys_Rialto_Financial_Report_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Financial report exported to CSV / Excel');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Financial Reports</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Complete financial statement, co-owner distributions, rental collections, and withholding taxes
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="primary" size="sm" icon={Download} onClick={handleExportCSV}>
            Export CSV
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard
          title="Total Invoiced Rent"
          value={formatINR(reportData.summary.totalInvoicedPaise)}
          icon={Building2}
          variant="blue"
          subtitle="Customer shared billing total"
        />
        <StatCard
          title="Total Inflow (Settled)"
          value={formatINR(reportData.summary.totalPaidPaise)}
          icon={CheckCircle2}
          variant="green"
          subtitle="Net received + TDS credited"
        />
        <StatCard
          title="TDS Withheld (31.2%)"
          value={formatINR(reportData.summary.totalTdsPaise)}
          icon={Calculator}
          variant="amber"
          subtitle="Recorded on Receipts"
        />
        <StatCard
          title="TDS Refunded (Stage 3)"
          value={formatINR(reportData.summary.totalTdsRefundedPaise || 0)}
          icon={ShieldCheck}
          variant="purple"
          subtitle={`${(reportData.tdsRefundedRecords || []).length} settled deductions`}
        />
        <StatCard
          title="Outstanding Rent"
          value={formatINR(reportData.summary.totalRentOutstandingPaise)}
          icon={Clock}
          variant="red"
          subtitle="Unpaid customer invoices"
        />
      </div>

      {/* Filters Card */}
      <Card>
        <CardBody className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-3 text-xs">
            {/* Owner Filter */}
            <div>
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

            {/* Tenant Filter */}
            <div>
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

            {/* Tax Year (Financial Year) */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Tax Year (FY)</label>
              <select
                value={taxYear}
                onChange={(e) => handleTaxYearChange(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600 font-medium text-slate-700 bg-amber-50/30"
              >
                <option value="">Select Tax Year</option>
                {taxYearOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* From Date */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">From Date</label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => handleDateFromChange(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>

            {/* To Date */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">To Date</label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => handleDateToChange(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>

            {/* Billing Month & Reset */}
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Billing Month</label>
                <input
                  type="month"
                  value={billingMonthFilter}
                  onChange={(e) => setBillingMonthFilter(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setOwnerFilter('');
                  setCustomerFilter('');
                  setBillingMonthFilter('');
                  setTaxYear('');
                  setDateFrom('');
                  setDateTo('');
                }}
                className="text-slate-500 hover:text-slate-700 h-[31px] px-2.5"
                title="Reset all filters"
              >
                Reset
              </Button>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* 1. Complete Financial Statement Table */}
      <Card>
        <CardHeader
          title="Complete Financial Statement"
          subtitle="Itemized invoice-by-invoice transaction statement: dates, co-owners, customers, collections, and withholdings"
        />
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-4">
              <TableSkeleton rows={5} cols={11} />
            </div>
          ) : sortedInvoices.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs">
              No statement transactions found for the selected filters.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold text-[11px] uppercase tracking-wider">
                <tr>
                  <th
                    className="py-3 px-3 cursor-pointer hover:bg-slate-100/60 select-none whitespace-nowrap"
                    onClick={() => handleStatementSort('invoice_date')}
                  >
                    <div className="flex items-center gap-1">
                      <span>Date</span>
                      {getSortIcon('invoice_date')}
                    </div>
                  </th>
                  <th
                    className="py-3 px-3 cursor-pointer hover:bg-slate-100/60 select-none whitespace-nowrap"
                    onClick={() => handleStatementSort('invoice_number')}
                  >
                    <div className="flex items-center gap-1">
                      <span>Invoice #</span>
                      {getSortIcon('invoice_number')}
                    </div>
                  </th>
                  <th
                    className="py-3 px-3 cursor-pointer hover:bg-slate-100/60 select-none"
                    onClick={() => handleStatementSort('customer_name')}
                  >
                    <div className="flex items-center gap-1">
                      <span>Tenant</span>
                      {getSortIcon('customer_name')}
                    </div>
                  </th>
                  <th
                    className="py-3 px-3 cursor-pointer hover:bg-slate-100/60 select-none whitespace-nowrap"
                    onClick={() => handleStatementSort('owner_name')}
                  >
                    <div className="flex items-center gap-1">
                      <span>Co-Owner</span>
                      {getSortIcon('owner_name')}
                    </div>
                  </th>
                  <th
                    className="py-3 px-3 text-right cursor-pointer hover:bg-slate-100/60 select-none whitespace-nowrap"
                    onClick={() => handleStatementSort('total_amount_paise')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Invoice Amount</span>
                      {getSortIcon('total_amount_paise')}
                    </div>
                  </th>
                  <th
                    className="py-3 px-3 text-right cursor-pointer hover:bg-slate-100/60 select-none whitespace-nowrap"
                    onClick={() => handleStatementSort('rent_paid_paise')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Rent Paid</span>
                      {getSortIcon('rent_paid_paise')}
                    </div>
                  </th>
                  <th
                    className="py-3 px-3 text-right cursor-pointer hover:bg-slate-100/60 select-none whitespace-nowrap"
                    onClick={() => handleStatementSort('rent_balance_paise')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Rent Balance</span>
                      {getSortIcon('rent_balance_paise')}
                    </div>
                  </th>
                  <th
                    className="py-3 px-3 text-right cursor-pointer hover:bg-slate-100/60 select-none whitespace-nowrap"
                    onClick={() => handleStatementSort('tds_withheld_paise')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>TDS Withheld</span>
                      {getSortIcon('tds_withheld_paise')}
                    </div>
                  </th>
                  <th
                    className="py-3 px-3 text-right cursor-pointer hover:bg-slate-100/60 select-none whitespace-nowrap text-purple-900"
                    onClick={() => handleStatementSort('tds_received_paise')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>TDS Received</span>
                      {getSortIcon('tds_received_paise')}
                    </div>
                  </th>
                  <th
                    className="py-3 px-3 text-right cursor-pointer hover:bg-slate-100/60 select-none whitespace-nowrap"
                    onClick={() => handleStatementSort('computed_outstanding_paise')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Outstanding Due</span>
                      {getSortIcon('computed_outstanding_paise')}
                    </div>
                  </th>
                  <th className="py-3 px-3 text-center whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {sortedInvoices.map((inv) => (
                  <tr key={inv.invoice_id} className="hover:bg-slate-50/50">
                    <td className="py-2.5 px-3 whitespace-nowrap text-slate-500 font-mono text-[11px]">
                      {formatDate(inv.invoice_date)}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                      {inv.invoice_number}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900 max-w-[170px] truncate" title={inv.customer_name}>
                      {inv.customer_name?.length > 18 ? `${inv.customer_name.slice(0, 18)}...` : inv.customer_name}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="font-medium text-slate-800">
                        {inv.owner_name?.length > 15 ? `${inv.owner_name.slice(0, 15)}...` : inv.owner_name}
                      </span>
                      <span className="text-[10px] text-slate-400 ml-1">[{inv.owner_suffix}]</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                      {formatINR(inv.total_amount_paise)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-700 whitespace-nowrap bg-emerald-50/20">
                      {formatINR(inv.rent_paid_paise || 0)}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {(inv.rent_balance_paise || 0) > 0 ? (
                        <span className="font-semibold text-rose-600">
                          {formatINR(inv.rent_balance_paise)}
                        </span>
                      ) : (
                        <span className="font-medium text-slate-400">₹0.00</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap bg-amber-50/20">
                      {(inv.tds_withheld_paise || 0) > 0 ? (
                        <span className="font-semibold text-amber-800">
                          {formatINR(inv.tds_withheld_paise)}
                        </span>
                      ) : (
                        <span className="font-medium text-slate-400">₹0.00</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold whitespace-nowrap bg-purple-50/20">
                      {(inv.tds_received_paise || 0) > 0 ? (
                        <span className="font-bold text-purple-800">
                          {formatINR(inv.tds_received_paise)}
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[11px]">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold whitespace-nowrap">
                      {(inv.computed_outstanding_paise || 0) > 0 ? (
                        <span className="text-red-600">
                          {formatINR(inv.computed_outstanding_paise)}
                        </span>
                      ) : (
                        <span className="text-emerald-600 font-semibold">₹0.00</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      <Badge
                        variant={
                          inv.payment_status === 'paid'
                            ? 'success'
                            : inv.payment_status === 'partially_paid' || inv.payment_status === 'partial'
                            ? 'warning'
                            : 'slate'
                        }
                        size="xs"
                      >
                        {inv.payment_status === 'paid'
                          ? 'Paid'
                          : inv.payment_status === 'partially_paid' || inv.payment_status === 'partial'
                          ? 'Partial'
                          : 'Pending'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-100/90 font-bold border-t-2 border-slate-300 text-slate-900">
                <tr>
                  <td colSpan={4} className="py-3 px-3 text-left uppercase text-[11px] font-bold text-slate-800">
                    Total Statement ({sortedInvoices.length} Invoices)
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-slate-900">
                    {formatINR(sortedInvoices.reduce((s, i) => s + (i.total_amount_paise || 0), 0))}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-emerald-800">
                    {formatINR(sortedInvoices.reduce((s, i) => s + (i.rent_paid_paise || 0), 0))}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-rose-700">
                    {formatINR(sortedInvoices.reduce((s, i) => s + (i.rent_balance_paise || 0), 0))}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-amber-900">
                    {formatINR(sortedInvoices.reduce((s, i) => s + (i.tds_withheld_paise || 0), 0))}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-purple-900">
                    {formatINR(sortedInvoices.reduce((s, i) => s + (i.tds_received_paise || 0), 0))}
                  </td>
                  <td className="py-3 px-3 text-right font-bold text-red-700">
                    {formatINR(sortedInvoices.reduce((s, i) => s + (i.computed_outstanding_paise || 0), 0))}
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </Card>

      {/* 2. Co-Owner Distribution Breakdown Table */}
      <Card>
        <CardHeader
          title="Co-Owner Financial Distribution Breakdown"
          subtitle="Invoiced amounts, collections, and TDS withheld allocated per property co-owner"
        />
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-4">
              <TableSkeleton rows={4} cols={7} />
            </div>
          ) : reportData.ownerBreakdown.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs">
              No distribution data available for the selected filters.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Co-Owner</th>
                  <th className="py-3 px-4">Suffix</th>
                  <th className="py-3 px-4">Bank Name</th>
                  <th className="py-3 px-4 text-right">Invoiced Amount</th>
                  <th className="py-3 px-4 text-right">Paid Rent</th>
                  <th className="py-3 px-4 text-right">TDS Withheld</th>
                  <th className="py-3 px-4 text-right text-purple-800">TDS Refunded</th>
                  <th className="py-3 px-4 text-right">Outstanding Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {reportData.ownerBreakdown.map((o) => (
                  <tr key={o.owner_id} className="hover:bg-slate-50/50">
                    <td className="py-3 px-4 font-bold text-slate-900">{o.owner_name}</td>
                    <td className="py-3 px-4 font-mono font-bold text-blue-600">[{o.invoice_suffix}]</td>
                    <td className="py-3 px-4 text-slate-800 font-semibold text-[11px]">
                      {extractBankName(o.bank_details)}
                    </td>
                    <td className="py-3 px-4 text-right font-medium text-slate-900">
                      {formatINR(o.invoiced_paise)}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-emerald-700">
                      {formatINR(o.paid_paise)}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-amber-800">
                      {formatINR(o.tds_paise)}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-purple-700 bg-purple-50/40">
                      {formatINR(o.tds_refunded_paise || 0)}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-red-600">
                      {formatINR(o.outstanding_paise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      {/* 3. Stage 3: TDS Refunded Settlement Report */}
      <Card>
        <CardHeader
          title="TDS Refunded & Settled Report (Stage 3)"
          subtitle="Tax withholding deductions fully refunded upon receipt of official TDS Certificate (drops outstanding tax to ₹0)"
        />
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-4">
              <TableSkeleton rows={4} cols={9} />
            </div>
          ) : (reportData.tdsRefundedRecords || []).length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs">
              No Stage 3 refunded TDS records found for the selected filters.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">TDS #</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Tenant</th>
                  <th className="py-3 px-4">Co-Owner</th>
                  <th className="py-3 px-4">Certificate #</th>
                  <th className="py-3 px-4">Invoice #</th>
                  <th className="py-3 px-4">Receipt #</th>
                  <th className="py-3 px-4 text-right">Refunded Amount</th>
                  <th className="py-3 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {(reportData.tdsRefundedRecords || []).map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">
                      {(r.tds_number || '').replace(/^TDS[-\s]*/i, '')}
                    </td>
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                      {formatDate(r.payment_date || r.certificate_received_at || r.created_at)}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">{r.customer_name}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-medium text-slate-800">{r.owner_name}</span>
                      <span className="text-[10px] text-slate-400 ml-1">[{r.owner_suffix}]</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-mono text-emerald-800 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        {r.certificate_number || 'Form 16A'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-purple-700">
                      {r.invoice_number || 'Direct'}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">
                      {r.receipt_number || '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-700">
                      {formatINR(r.tds_amount_paise)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-100/70 px-2 py-0.5 rounded-full">
                        Refunded ✓
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>
    </div>
  );
};
