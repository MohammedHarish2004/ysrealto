import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Download,
  BookOpen,
  CheckCircle2,
  Clock,
  RotateCcw,
  Search,
  Receipt,
  FileText,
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

export const StatementReports = () => {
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
  const [taxYearFilterVal, setTaxYearFilterVal] = useState({ year: 2026, quarter: '' });
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Sorting
  const [sortConfig, setSortConfig] = useState({ key: 'rawDate', direction: 'asc' });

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
      toast.error('Failed to load statement ledger report');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [ownerFilter, customerFilter, dateFrom, dateTo, toast]);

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

  // Compile Statement Ledger Items with Running Balance
  const statementLedgerItems = useMemo(() => {
    const rawItems = [];

    // Invoices (split into Net Rent invoice and TDS invoice rows when TDS exists)
    (reportData.invoices || []).forEach((inv, invIdx) => {
      const rawDate = inv.invoice_date || '';
      const totalAmt = (inv.total_amount_paise || 0) / 100;
      const tdsAmt = (inv.tds_amount_paise || 0) / 100;
      const rentAmt = Math.max(0, totalAmt - tdsAmt);
      const ownerLabel = `${inv.owner_name || ''}${inv.owner_suffix ? ` [${inv.owner_suffix}]` : ''}`;

      if (tdsAmt > 0) {
        // Row 1: Net Rent invoice row
        rawItems.push({
          id: `inv-${inv.id}-rent`,
          rawDate,
          date: formatDate(rawDate),
          no: inv.invoice_number || '',
          reference: inv.invoice_number || '',
          detail: 'Invoice',
          tenant: inv.customer_name || '',
          tenantId: inv.customer_id,
          coOwner: ownerLabel,
          ownerId: inv.owner_id,
          amount: rentAmt,
          paidAmount: 0,
          balanceChange: rentAmt, // Debit: Increases account receivable
          order: 1,
          invIndex: invIdx,
          isTdsRow: 0,
        });

        // Row 2: TDS component row
        rawItems.push({
          id: `inv-${inv.id}-tds`,
          rawDate,
          date: formatDate(rawDate),
          no: `${inv.invoice_number || ''} (TDS)`,
          reference: inv.invoice_number || '',
          detail: 'Invoice (TDS)',
          tenant: inv.customer_name || '',
          tenantId: inv.customer_id,
          coOwner: ownerLabel,
          ownerId: inv.owner_id,
          amount: tdsAmt,
          paidAmount: 0,
          balanceChange: tdsAmt, // Debit: Increases account receivable
          order: 1,
          invIndex: invIdx,
          isTdsRow: 1,
        });
      } else {
        rawItems.push({
          id: `inv-${inv.id}`,
          rawDate,
          date: formatDate(rawDate),
          no: inv.invoice_number || '',
          reference: inv.invoice_number || '',
          detail: 'Invoice',
          tenant: inv.customer_name || '',
          tenantId: inv.customer_id,
          coOwner: ownerLabel,
          ownerId: inv.owner_id,
          amount: totalAmt,
          paidAmount: 0,
          balanceChange: totalAmt,
          order: 1,
          invIndex: invIdx,
          isTdsRow: 0,
        });
      }
    });

    // Receipts (Bank Transfer & Credit Settlements)
    (reportData.receipts || []).forEach((r) => {
      const isCredit = r.payment_mode === 'Credit' || String(r.receipt_number).startsWith('CR-');
      const creditApplied = (r.credit_applied_paise || 0) / 100;
      const bankReceived = (r.amount_received_paise || 0) / 100;
      const totalSettlement = r.total_settlement_paise ? r.total_settlement_paise / 100 : bankReceived + creditApplied;

      let detail = 'Bank Receipt';
      if (isCredit) {
        detail = 'Credit Settlement';
      } else if (creditApplied > 0) {
        detail = 'Bank Transfer + Credit';
      }

      const rawDate = r.payment_date || (r.created_at ? r.created_at.split('T')[0] : '');

      rawItems.push({
        id: `rec-${r.id}`,
        rawDate,
        date: formatDate(rawDate),
        no: r.receipt_number || '',
        reference: r.invoice_number || (r.invoices && r.invoices.length > 0 ? r.invoices[0].invoice_number : ''),
        detail,
        tenant: r.customer_name || '',
        tenantId: r.customer_id,
        coOwner: `${r.owner_name || ''}${r.owner_suffix ? ` [${r.owner_suffix}]` : ''}`,
        ownerId: r.owner_id,
        amount: 0,
        paidAmount: totalSettlement,
        balanceChange: -totalSettlement, // Credit: Reduces account receivable
        order: 2,
        invIndex: 999999,
        isTdsRow: 0,
      });
    });

    // Filter by Search Term if present
    let filtered = rawItems;
    if (searchTerm.trim()) {
      const term = searchTerm.trim().toLowerCase();
      filtered = filtered.filter(
        (it) =>
          (it.no && it.no.toLowerCase().includes(term)) ||
          (it.reference && it.reference.toLowerCase().includes(term)) ||
          (it.tenant && it.tenant.toLowerCase().includes(term)) ||
          (it.coOwner && it.coOwner.toLowerCase().includes(term)) ||
          (it.detail && it.detail.toLowerCase().includes(term))
      );
    }

    // Sort chronologically
    filtered.sort((a, b) => {
      const dateA = a.rawDate || '';
      const dateB = b.rawDate || '';
      if (dateA !== dateB) return dateA.localeCompare(dateB);
      if (a.order !== b.order) return a.order - b.order;
      if (a.invIndex !== undefined && b.invIndex !== undefined && a.invIndex !== b.invIndex) {
        return a.invIndex - b.invIndex;
      }
      return (a.isTdsRow || 0) - (b.isTdsRow || 0);
    });

    // Calculate Running Balance
    let running = 0;
    return filtered.map((item) => {
      running += item.balanceChange;
      return {
        ...item,
        balance: running,
      };
    });
  }, [reportData.invoices, reportData.receipts, searchTerm]);

  // Totals & Counts for Statement Ledger
  const statementTotals = useMemo(() => {
    let totalInvoiced = 0;
    let totalReceived = 0;
    const tenantSet = new Set();
    const ownerSet = new Set();

    statementLedgerItems.forEach((it) => {
      totalInvoiced += it.amount || 0;
      totalReceived += it.paidAmount || 0;
      if (it.tenantId) tenantSet.add(it.tenantId);
      else if (it.tenant) tenantSet.add(it.tenant);

      if (it.ownerId) ownerSet.add(it.ownerId);
      else if (it.coOwner) ownerSet.add(it.coOwner);
    });

    const closingBalance =
      statementLedgerItems.length > 0 ? statementLedgerItems[statementLedgerItems.length - 1].balance : 0;

    return {
      totalInvoiced,
      totalReceived,
      closingBalance,
      tenantCount: tenantSet.size,
      ownerCount: ownerSet.size,
      recordCount: statementLedgerItems.length,
    };
  }, [statementLedgerItems]);

  // Export Statement of Account exactly matching current statement model
  const handleExportStatementCSV = () => {
    if (statementLedgerItems.length === 0) {
      toast.info('No statement ledger records to export with current filters');
      return;
    }

    const selectedOwner = owners.find((o) => String(o.id) === String(ownerFilter));
    const selectedCustomer = customers.find((c) => String(c.id) === String(customerFilter));

    const filterRows = [
      ['STATEMENT OF ACCOUNT / FINANCIAL LEDGER'],
      [`Generated: ${new Date().toLocaleDateString()}`],
      [
        `Entity / Filter: ${
          selectedCustomer
            ? `Tenant: ${selectedCustomer.company_name}`
            : selectedOwner
            ? `Co-Owner: ${selectedOwner.name} [${selectedOwner.invoice_suffix}]`
            : 'All Tenants & Co-Owners'
        }`,
      ],
      [
        `Period: ${
          dateFrom && dateTo ? `${dateFrom} to ${dateTo}` : 'Complete History (All Dates)'
        }`,
      ],
      [],
    ];

    const headers = [
      'Date',
      'No.',
      'Reference',
      'Detail',
      'Tenant',
      'Co-Owner',
      'Invoice Amount (Dr)',
      'Receipt Amount (Cr)',
      'Balance (INR)',
    ];

    const dataRows = statementLedgerItems.map((item) => [
      `"${item.date || ''}"`,
      `"${item.no || ''}"`,
      `"${(item.reference || '').replace(/"/g, '""')}"`,
      `"${item.detail || ''}"`,
      `"${(item.tenant || '').replace(/"/g, '""')}"`,
      `"${(item.coOwner || '').replace(/"/g, '""')}"`,
      (item.amount || 0).toFixed(2),
      (item.paidAmount || 0).toFixed(2),
      (item.balance || 0).toFixed(2),
    ]);

    // Footer summary row
    const totalsRow = [
      `"TOTAL (${statementTotals.tenantCount} Tenants, ${statementTotals.ownerCount} Co-Owners, ${statementTotals.recordCount} Transactions)"`,
      '""',
      '""',
      '""',
      '""',
      '""',
      statementTotals.totalInvoiced.toFixed(2),
      statementTotals.totalReceived.toFixed(2),
      statementTotals.closingBalance.toFixed(2),
    ];

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      filterRows.map((r) => r.join(',')).join('\n') +
      headers.join(',') +
      '\n' +
      dataRows.map((r) => r.join(',')).join('\n') +
      '\n' +
      totalsRow.join(',');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Statement_of_Account_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast.success(`Exported ${statementLedgerItems.length} statement records to CSV / Excel`);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-purple-600" />
            Statement Reports
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time Statement of Account / Financial Ledger with itemized invoices, collections, and running balance
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="primary" size="sm" icon={Download} onClick={handleExportStatementCSV}>
            Export Statement Excel / CSV
          </Button>
        </div>
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          title="Total Invoiced (Debit)"
          value={formatINR(Math.round(statementTotals.totalInvoiced * 100))}
          icon={FileText}
          variant="blue"
          subtitle="Total receivable charged"
        />
        <StatCard
          title="Total Received (Credit)"
          value={formatINR(Math.round(statementTotals.totalReceived * 100))}
          icon={CheckCircle2}
          variant="emerald"
          subtitle="Bank payments + settlements"
        />
        <StatCard
          title="Closing Balance"
          value={formatINR(Math.round(statementTotals.closingBalance * 100))}
          icon={Clock}
          variant={statementTotals.closingBalance > 0 ? 'rose' : 'green'}
          subtitle={statementTotals.closingBalance > 0 ? 'Net outstanding receivable' : 'Settled account'}
        />
        <StatCard
          title="Total Transactions"
          value={statementTotals.recordCount}
          icon={Receipt}
          variant="purple"
          subtitle={`${statementTotals.tenantCount} Tenants, ${statementTotals.ownerCount} Co-Owners`}
        />
      </div>

      {/* Filter Bar */}
      <Card>
        <CardBody className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-[1.4fr_1fr_1fr_1.1fr_minmax(260px,1.5fr)_auto] gap-3 items-end text-xs">
            {/* Search */}
            <div className="w-full">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Search</label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="No., Ref, Tenant, Owner..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-600"
                />
              </div>
            </div>

            {/* Tenant Filter */}
            <div className="w-full">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Tenant</label>
              <select
                value={customerFilter}
                onChange={(e) => setCustomerFilter(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-600 truncate"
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
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-600 truncate"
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
                  className="w-full min-w-0 px-2 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-600"
                />
                <span className="text-slate-400 text-xs text-center shrink-0">-</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setTaxYearFilterVal((prev) => ({ ...prev, quarter: '' }));
                  }}
                  className="w-full min-w-0 px-2 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-600"
                />
              </div>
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

      {/* Statement Ledger Table: Matches Exact Excel Model */}
      <Card>
        <CardHeader
          title="Statement of Account / Financial Ledger"
          subtitle={`Itemized chronological ledger with running balance (${statementLedgerItems.length} transactions)`}
        />
        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-4">
              <TableSkeleton rows={6} cols={9} />
            </div>
          ) : statementLedgerItems.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-xs">
              No statement transactions found for the selected filters.
            </div>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-50/90 border-b border-slate-200 text-slate-600 font-semibold text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-3.5 whitespace-nowrap">Date</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">No.</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">Reference</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">Detail</th>
                  <th className="py-3 px-3.5">Tenant</th>
                  <th className="py-3 px-3.5 whitespace-nowrap">Co-Owner</th>
                  <th className="py-3 px-3.5 text-right whitespace-nowrap bg-blue-50/20 text-blue-950">
                    Invoice Amount (Dr)
                  </th>
                  <th className="py-3 px-3.5 text-right whitespace-nowrap bg-emerald-50/20 text-emerald-950">
                    Receipt Amount (Cr)
                  </th>
                  <th className="py-3 px-3.5 text-right whitespace-nowrap font-bold text-slate-900 bg-slate-100/50">
                    Balance (INR)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {statementLedgerItems.map((item) => (
                  <tr
                    key={item.id}
                    className={`hover:bg-slate-50/50 transition ${
                      item.detail.includes('TDS')
                        ? 'bg-amber-50/20'
                        : item.detail.includes('Receipt') || item.detail.includes('Credit')
                        ? 'bg-emerald-50/10'
                        : ''
                    }`}
                  >
                    <td className="py-3 px-3.5 text-slate-500 whitespace-nowrap font-mono">{item.date}</td>
                    <td className="py-3 px-3.5 font-bold text-slate-900 whitespace-nowrap font-mono">{item.no}</td>
                    <td className="py-3 px-3.5 text-slate-500 whitespace-nowrap font-mono">{item.reference || '—'}</td>
                    <td className="py-3 px-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${
                          item.detail === 'Invoice'
                            ? 'bg-blue-50 text-blue-800 border-blue-200'
                            : item.detail === 'Invoice (TDS)'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : item.detail === 'Credit Settlement'
                            ? 'bg-purple-50 text-purple-800 border-purple-200'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        }`}
                      >
                        {item.detail}
                      </span>
                    </td>
                    <td className="py-3 px-3.5 font-medium text-slate-900 max-w-[180px] truncate">{item.tenant.slice(0, 15) + "..."}</td>
                    <td className="py-3 px-3.5 whitespace-nowrap font-medium text-slate-800">{item.coOwner.slice(0, 15) + "..."}</td>
                    <td className="py-3 px-3.5 text-right font-medium text-slate-900 bg-blue-50/10 whitespace-nowrap">
                      {item.amount > 0 ? formatINR(Math.round(item.amount * 100)) : '—'}
                    </td>
                    <td className="py-3 px-3.5 text-right font-semibold text-emerald-700 bg-emerald-50/10 whitespace-nowrap">
                      {item.paidAmount > 0 ? formatINR(Math.round(item.paidAmount * 100)) : '—'}
                    </td>
                    <td
                      className={`py-3 px-3.5 text-right font-bold whitespace-nowrap ${
                        item.balance > 0 ? 'text-rose-600 bg-rose-50/20' : 'text-emerald-700 bg-emerald-50/20'
                      }`}
                    >
                      {formatINR(Math.round(item.balance * 100))}
                    </td>
                  </tr>
                ))}
              </tbody>

              {/* Table Footer: Total Price Sums & Total Counts */}
              <tfoot className="bg-slate-100/90 border-t-2 border-slate-300 text-xs">
                <tr>
                  <td colSpan={6} className="py-3.5 px-3.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-extrabold uppercase tracking-wider text-slate-900">TOTAL</span>
                      <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full font-bold text-[11px]">
                        {statementTotals.tenantCount} {statementTotals.tenantCount === 1 ? 'Tenant' : 'Tenants'}
                      </span>
                      <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full font-bold text-[11px]">
                        {statementTotals.ownerCount} {statementTotals.ownerCount === 1 ? 'Co-Owner' : 'Co-Owners'}
                      </span>
                      <span className="text-slate-500 font-medium text-[11px]">
                        ({statementTotals.recordCount} {statementTotals.recordCount === 1 ? 'Transaction' : 'Transactions'})
                      </span>
                    </div>
                  </td>
                  <td className="py-3.5 px-3.5 text-right font-extrabold text-blue-950 bg-blue-50/30 whitespace-nowrap">
                    {formatINR(Math.round(statementTotals.totalInvoiced * 100))}
                  </td>
                  <td className="py-3.5 px-3.5 text-right font-extrabold text-emerald-700 bg-emerald-50/30 whitespace-nowrap">
                    {formatINR(Math.round(statementTotals.totalReceived * 100))}
                  </td>
                  <td
                    className={`py-3.5 px-3.5 text-right font-extrabold whitespace-nowrap ${
                      statementTotals.closingBalance > 0
                        ? 'text-rose-700 bg-rose-50/60'
                        : 'text-emerald-700 bg-emerald-50/60'
                    }`}
                  >
                    {formatINR(Math.round(statementTotals.closingBalance * 100))}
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
